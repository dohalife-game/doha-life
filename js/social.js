// Being together: messages, groups, community events, gestures, handshakes, sitting down, following a friend.
// The phone (cell.js) shows most of this; the server part is server/social.py.
import { esc } from './net.js';
import { fmtQAR, angleDamp, wrapAngle } from './util.js';
import { hold } from './npcs.js';

// gesture: [icon, name, pose on foot, pose while sitting, seconds, words]
export const GESTURES = {
  salam: ['🤲', 'Salam', 'heart', 'sitwave', 2.6, 'As-salamu alaykum!'], wave: ['👋', 'Wave', 'wave', 'sitwave', 2.4, ''], talk: ['🗣', 'Talk', 'talk', 'sittalk', 6, ''], clap: ['👏', 'Clap', 'clap', 'sitclap', 3, ''],
  point: ['👉', 'Point', 'point', null, 2.4, ''], thanks: ['💚', 'Shukran', 'heart', null, 2.2, 'Shukran!'], dua: ['🕋', "Du'a", 'dua', null, 6, ''], floor: ['🧘', 'Sit on the ground', null, null, 0, ''],
};

export const pin = x => x.replace(/^(📍 .+) \(-?\d+,-?\d+\)$/, '$1'); // a shared place without its numbers

export class Social {
  constructor(G) { this.G = G; this.d = { chats: [], groups: [], events: [] }; this.msgs = {}; this.shaking = null; this.seat = null; this.ft = 0; this.et = 0; this.told = new Set(); }
  get on() { return !!this.G.net?.online; }
  get unread() { return this.d.chats.reduce((s, c) => s + c.new, 0); }
  get invites() { return this.d.groups.filter(g => g.st === 'inv').length; }
  async load() {
    if (!this.on) return; if (this.busy) { this.again = true; return; } this.busy = true; const r = await this.G.net.act('social'); this.busy = false; if (r.ok) { this.d = r.d; this.ready = true; this.refresh(); } if (this.again) { this.again = false; this.load(); }
  }
  soon() { clearTimeout(this.lt); this.lt = setTimeout(() => this.load(), 250); }
  refresh() { const C = this.G.cell; C.badges(); for (const a of ['messages', 'chat', 'friends', 'friend', 'groups', 'group', 'events']) C.refresh(a); }
  async act(a, m, quiet) { const r = await this.G.net.act(a, m); if (!r.ok && !quiet) { this.G.ui.toast('⚠ ' + r.err, 4); this.G.audio.error(); } return r; }

  // ---------- messages ----------
  direct(id) { const me = this.G.net.me?.id; return `d:${Math.min(me, id)}:${Math.max(me, id)}`; }
  async open(c) { const r = await this.act('msgget', { c }); if (!r.ok) return false; this.msgs[c] = r.d.msgs; const o = this.d.chats.find(q => q.c === c); if (o) o.new = 0; this.G.cell.badges(); return true; }
  async say(c, x) { const r = await this.act('msgsend', { c, x }); if (!r.ok) return false; (this.msgs[c] ||= []).push(r.d.m); const o = this.d.chats.find(q => q.c === c); if (o) o.last = { t: r.d.m.i / 1000, me: true, x: r.d.m.x }; return true; }

  onEvent(m) {
    const G = this.G, ui = G.ui, C = G.cell; switch (m.kind) {
      case 'msg': { const l = this.msgs[m.c]; if (l && !l.some(q => q.i === m.m.i)) l.push(m.m); const o = this.d.chats.find(q => q.c === m.c); if (o) o.last = { t: m.m.i / 1000, me: false, x: m.m.x }; if (C.on && C.app === 'chat' && C.arg === m.c) { G.net.act('msgget', { c: m.c }); C.refresh('chat', true); G.audio.click(); return; } if (o) o.new++; else this.soon(); C.alert('💬', m.g ? `${m.name} · ${m.g}` : m.name, pin(m.m.x), () => C.open('chat', m.c)); this.refresh(); break; }
      case 'social': this.soon(); break;
      case 'groupInvite': this.soon(); ui.notify(`👥 ${esc(m.name)} invites you to the group "${esc(m.group)}".`, [['Join', () => this.join(m.g, true)], ['No thanks', () => this.join(m.g, false)]], 40); break;
      case 'eventNew': this.soon(); ui.notify(`📅 ${esc(m.name)} plans "${esc(m.event)}" at ${esc(m.place)} ${m.mins ? `in ${this.mins(m.mins)}` : 'now'}.`, [["I'll come", () => this.go(m.e, true)], ['Not now', null]], 40); break;
      case 'eventYes': this.soon(); ui.toast(`📅 ${m.name} will come to "${m.event}".`, 4); break;
      case 'eventOff': this.soon(); ui.toast(`📅 ${m.name} cancelled "${m.event}".`, 5); break;
      case 'eventHere': this.soon(); ui.missionBanner('🤝 ' + m.name + ' is here', `Welcome them to "${m.event}".${m.pts ? ` +${m.pts} Hasanat for bringing people together.` : ''}`, true); break;
      case 'transfer': ui.moneyPop(m.amt); G.audio.cash(); C.alert('🏦', 'Doha Life Bank', `${m.name} sent you ${fmtQAR(m.amt)}.`, () => C.open('bank')); C.refresh('bank'); break;
      case 'shake': ui.notify(`🤝 ${esc(m.name)} wants to shake your hand.`, [['Shake hands', () => this.act('shake', { to: m.from, ok: true })], ['Hand on heart', () => { this.act('shake', { to: m.from, ok: false }, true); this.gesture('salam'); }]], 20); break;
      case 'shakeGo': { const r = G.net.players.get(m.with), P = G.player; if (!r || P.state !== 'foot') break; this.seat = null; P.state = 'busy'; P.busyMode = 'move'; P.vel.set(0, 0, 0); P.speedH = 0; this.shaking = { r, t: 0 }; break; }
      case 'shakeNo': ui.toast(`${m.name} greets you with a hand on the heart.`, 3); break;
    }
  }
  async join(g, ok) { const r = await this.act('groupans', { g, ok }); if (r.ok && ok) this.G.ui.toast(`👥 You joined "${r.d.name}".`); this.load(); }
  async go(id, ok) { const r = await this.act('eventgo', { id, ok }); if (r.ok && ok) { const e = this.d.events.find(q => q.id === id); this.G.ui.toast('📅 You are on the guest list.' + (e ? '' : ''), 3); } await this.load(); }
  mins(n) { return n < 1 ? 'a moment' : n < 60 ? Math.round(n) + ' min' : n < 1440 ? (n / 60).toFixed(n % 60 ? 1 : 0) + ' h' : Math.round(n / 1440) + ' day' + (n >= 2160 ? 's' : ''); }
  when(e) { const m = (e.t - Date.now() / 1000) / 60; return m > 1 ? `in ${this.mins(m)}` : m > -60 ? 'now' : 'over'; }

  // ---------- events in the city ----------
  markers() { return this.on ? this.d.events.filter(e => (e.me || e.owner === this.G.net.me?.id) && e.t - Date.now() / 1000 < 1800) : []; }
  interactables() {
    if (!this.on) return []; const K = this.G.life.social, t = Date.now() / 1000; return this.d.events.filter(e => e.me !== 'here' && e.t - K.early * 60 < t).map(e => ({ x: e.x, z: e.z, r: K.near - 5, w: 30, label: `${K.events[e.kind]?.[0] || '📅'} Join "${e.name}"`, action: () => this.arrive(e) }));
  }
  async arrive(e) {
    if (this.coming) return; this.coming = true; const r = await this.act('eventhere', { id: e.id }); e.me = 'here'; this.coming = false; if (!r.ok) return; const G = this.G; G.audio.success(); G.ui.missionBanner('📅 ' + e.name, r.d.pts ? `${r.d.here} people are here. +${r.d.pts} Hasanat for spending time with your community.` : r.d.here > 1 ? `${r.d.here} people are here. Enjoy!` : 'You are the first one here. Others will see that you arrived.', true); this.load();
  }

  // ---------- gestures ----------
  gesture(k) {
    const g = GESTURES[k], P = this.G.player, G = this.G; if (!g) return false; if (k === 'floor') { if (P.state !== 'foot' || !P.grounded) return false; this.sitAt({ x: P.pos.x, z: P.pos.z, yaw: P.yaw, floor: true, out: [P.pos.x, P.pos.z] }); return true; }
    const pose = P.state === 'sit' ? (P.busyMode === 'cross' ? null : g[3]) : P.state === 'foot' ? g[2] : null; if (!pose) { G.ui.toast(P.state === 'drive' || P.state === 'ride' ? 'Get out of the car first.' : 'Not possible right now.'); return false; }
    if (P.state === 'sit') { this.sitG = { t: g[4], back: P.busyMode.startsWith('sit') ? 'sit' : P.busyMode }; P.busyMode = pose; } else P.gesture = { mode: pose, t: g[4] }; if (g[5]) { G.ui.bubble({ pos: P.pos, root: P.char.root }, g[5], 2.5); if (this.on) G.net.send({ t: 'emote', e: k }); } if (k === 'clap') G.audio.clap?.(); return true;
  }
  async askShake(r) { const q = await this.act('shake', { to: r.id }); if (q.ok) this.G.ui.toast(`🤝 You offer ${r.name} your hand…`, 3); }

  // ---------- sitting on benches, terraces and in cafés ----------
  seats() {
    const G = this.G, P = G.player; if (P.state !== 'foot' || this.shaking) return []; const L = G.mode === 'inside' ? (G.school?.here ? G.school.seats : G.crowd.I && G.interiors.poi === G.crowd.poi ? G.crowd.seats : []).map(s => ({ s, fx: s.p[0], fz: s.p[1] })) : G.npcs.seats.map(s => ({ s, fx: s.fx, fz: s.fz })); let b = null, bd = 1.5; for (const q of L) { if (q.s.who) continue; const d = Math.min(Math.hypot(q.s.x - P.pos.x, q.s.z - P.pos.z), Math.hypot(q.fx - P.pos.x, q.fz - P.pos.z) + 0.2); if (d < bd) { bd = d; b = q; } }
    if (!b || [...(G.net?.players.values() || [])].some(r => r.buf.length && Math.hypot(r.pos.x - b.s.x, r.pos.z - b.s.z) < 0.45)) return []; return [{ x: b.s.x, z: b.s.z, r: 1.8, w: 0.5, label: 'Sit down', action: () => this.sitAt({ x: b.s.x, z: b.s.z, yaw: b.s.yaw, out: [b.fx, b.fz], s: b.s }) }];
  }
  sitAt(q) {
    const G = this.G, P = G.player; if (P.state !== 'foot') return; if (q.s) q.s.who = P; this.seat = { ...q, t: 0, k: 0, from: [P.pos.x, P.pos.z] }; P.state = 'sit'; P.busyMode = q.floor ? 'cross' : 'sit'; P.vel.set(0, 0, 0); P.speedH = 0; P.gesture = null; this.mode = G.mode; G.ui.toast('Press E or move to stand up.', 2);
  }
  stand() { const P = this.G.player, s = this.seat; this.seat = null; this.sitG = null; if (s?.s?.who === P) s.s.who = null; if (P.state !== 'sit') return; P.state = 'foot'; P.pos.x = s.out[0]; P.pos.z = s.out[1]; P.vy = 0; P.grounded = true; }

  // ---------- every frame ----------
  update(dt) {
    const G = this.G, P = G.player, I = G.input, ui = G.ui;
    const s = this.seat; if (s) {
      if (P.state !== 'sit' || G.mode !== this.mode) { if (s.s?.who === P) s.s.who = null; this.seat = null; }
      else { s.t += dt; s.k = Math.min(1, s.k + dt * 3); P.pos.x = s.from[0] + (s.x - s.from[0]) * s.k; P.pos.z = s.from[1] + (s.z - s.from[1]) * s.k; P.pos.y = P.groundAt(P.pos.x, P.pos.z); P.yaw = angleDamp(P.yaw, s.yaw, 9, dt); if (this.sitG && (this.sitG.t -= dt) <= 0) { P.busyMode = this.sitG.back; this.sitG = null; } ui.prompt('Stand up', 'E'); const a = I.axes(); if (!ui.modalOpen && !G.net.chatOpen && s.t > 0.6 && (I.pressed('KeyE') || I.pressed('KeyF') || I.pressed('Space') || Math.hypot(a.x, a.y) > 0.5)) { I.consume('KeyE'); I.consume('KeyF'); this.stand(); } }
    }
    const h = this.shaking; if (h) { // walk up to each other, shake hands, step back
      h.t += dt; const r = h.r; if (P.state !== 'busy' || !G.net.players.has(r.id) || h.t > 5) { if (P.state === 'busy') P.state = 'foot'; this.shaking = null; }
      else { const dx = r.pos.x - P.pos.x, dz = r.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1, gap = d - 1.02; P.yaw = angleDamp(P.yaw, Math.atan2(dx, dz), 7, dt); if (!h.at) { const v = Math.max(-1.2, Math.min(1.6, gap * 2)); P.pos.x += dx / d * v * 0.5 * dt * 2; P.pos.z += dz / d * v * 0.5 * dt * 2; if (Math.abs(gap) < 0.07 || h.t > 2.4) { h.at = h.t; P.busyMode = 'shake'; G.audio.click(); } } else if (h.t - h.at > 2.3) { P.state = 'foot'; this.shaking = null; } }
    }
    if (P.gesture && ((P.gesture.t -= dt) <= 0 || P.state !== 'foot' || P.speedH > 0.35 || !P.grounded)) P.gesture = null;
    // the phone in your hand, also seen by others
    P.texting = G.cell.on && (P.state === 'foot' || P.state === 'sit') && !P.gesture && !P.carry && !P.cartOn; if (P.char) hold(P, P.texting ? 'phone' : P.cartOn ? 'cart' : null);
    // keep the way to a friend up to date
    if ((this.ft -= dt) < 0) { this.ft = 2; const w = ui.waypoint; if (w?.follow) { const r = G.net.players.get(w.follow); if (!r) ui.waypoint = { ...w, follow: 0 }; else { const p = r.vehicle ? r.vehicle.pos : r.pos; if (!r.inside && Math.hypot(p.x - w.x, p.z - w.z) > 35) ui.waypoint = { x: p.x, z: p.z, name: r.name, follow: w.follow }; } } }
    if ((this.et -= dt) < 0) { this.et = 5; if (this.on && !this.ready) this.load(); const t = Date.now() / 1000; for (const e of this.d.events) { const k = e.id + (e.t < t ? 'b' : 'a'); if (e.me && e.me !== 'here' && e.t - t < 120 && e.t - t > -600 && !this.told.has(k)) { this.told.add(k); G.cell.alert('📅', e.name, `${e.t > t ? 'Starts in a moment' : 'It has started'} at ${e.place}.`, () => ui.setWaypoint(e.x, e.z, e.place)); } } const o = G.nav.here, e = this.on && !this.coming && this.d.events.find(e => e.me === 'yes' && e.t <= t && Math.hypot(e.x - o.x, e.z - o.z) < G.life.social.near - 4); if (e) this.arrive(e); // guests who said they come are noticed by themselves
      this.d.events = this.d.events.filter(e => e.t + G.life.social.open * 60 > t); }
  }
  follow(id) { const r = this.G.net.players.get(id); if (!r) { this.G.ui.toast('They are not in your session.'); return; } const p = r.vehicle ? r.vehicle.pos : r.pos; this.G.ui.waypoint = { x: p.x, z: p.z, name: r.name, follow: id }; this.G.ui.toast(`🧭 The GPS now follows ${r.name}.`, 3); }
}
export { wrapAngle };
