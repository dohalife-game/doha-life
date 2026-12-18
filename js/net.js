// Online multiplayer client: accounts, sessions (rooms), real-time remote players & cars, chat, friends,
// server-validated actions. Talks to server/server.py over one WebSocket.
import { keep, tr } from './i18n.js';
import * as THREE from 'three';
import { hold } from './npcs.js';
import { GESTURES } from './social.js';
import { Character } from './character.js';
import { FINISHES, Vehicle, RIMS, TINTS } from './vehicles.js';
import { clamp, angleDamp, fmtQAR } from './util.js';
import { newest } from './offline.js';

const TOKEN_KEY = 'dohalife_token';
const NAME_KEY = 'dohalife_name';
const PROTECTED = ['money', 'bank', 'hasanat', 'vehicles', 'properties', 'businesses', 'bizData', 'wardrobe', 'furniture', 'homes', 'goods', 'missions', 'q', 'photos', 'hidden', 'visited', 'stats', 'deeds', 'transactions', 'goals'];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _seat = new THREE.Vector3();

function nameTag(name, friend, sub, role) {
  const c = document.createElement('canvas'); c.width = 256; c.height = sub ? 100 : 64;
  const x = c.getContext('2d');
  x.font = 'bold 30px Segoe UI, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const w = Math.min(250, x.measureText(name).width + 34);
  x.fillStyle = 'rgba(10,14,20,0.62)'; x.beginPath(); x.roundRect(128 - w / 2, 8, w, 46, 18); x.fill();
  x.fillStyle = friend ? '#7dffb0' : '#ffffff'; x.fillText((friend ? '★ ' : '') + name, 128, 32);
  if (sub) { x.font = 'bold 22px Segoe UI, Tahoma, Arial'; const w2 = Math.min(250, x.measureText(sub).width + 26); x.fillStyle = role === 'teacher' ? 'rgba(176,112,10,0.9)' : role === 'student' ? 'rgba(31,95,147,0.9)' : 'rgba(10,14,20,0.62)'; x.beginPath(); x.roundRect(128 - w2 / 2, 62, w2, 32, 14); x.fill(); x.fillStyle = '#fff'; x.fillText(sub, 128, 79); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true, fog: false }));
  s.scale.set(1.9, sub ? 0.74 : 0.48, 1); s.renderOrder = 5; s.userData.h = s.scale.y;
  return s;
}

const POSES = new Set(['drive', 'ride', 'sit', 'takbir', 'qiyam', 'ruku', 'itidal', 'sujud', 'julus', 'salamR', 'salamL', 'down', 'wave', 'help', 'talk', 'carry', 'door', 'cross', 'shake', 'heart', 'sittalk', 'sitwave', 'sitclap', 'clap', 'point', 'dua', 'beg']);

class Remote {
  constructor(net, info) {
    this.net = net; this.G = net.G; this.id = info.id; this.name = info.name; this.buf = [];
    this.pos = new THREE.Vector3(); this.yaw = 0; this.anim = 'move'; this.speed = 0; this.inside = null; this.ride = 0; this.vehData = 0;
    this.setLook(info.look || {});
  }
  setLook(look) {
    const G = this.G;
    if (this.char) { G.scene.remove(this.char.root); this.char.dispose(); this.held = this.prop = null; }
    this.look = look; this.char = new Character(look, { hi: true }); this.root = this.char.root;
    G.scene.add(this.char.root);
    if (this.tag) this.root.add(this.tag); else this.refreshTag();
  }
  refreshTag() {
    if (this.tag) { this.root.remove(this.tag); this.tag.material.map.dispose(); }
    const G = this.G, role = G.school?.roleOf(this.id), v = G.voice?.on && G.voice.states.get(this.id), sub = [role ? tr(role === 'teacher' ? 'Teacher' : 'Student') : '', v ? (v.mic && !G.school?.mutedNow(this.id) ? '🎤' : '🔇') : ''].filter(Boolean).join(' ');
    this.tag = nameTag(this.name, this.net.isFriend(this.id), sub, role); this.tag.position.y = sub ? 2.12 : 2.25; this.root.add(this.tag);
  }
  push(s) {
    const l = this.buf[this.buf.length - 1], me = this.G.player?.vehicle?.pos || this.G.player?.pos, d = me ? Math.hypot(s.x - me.x, s.z - me.z) : 0;
    this.step = d < 80 ? 0.1 : d < 300 ? 0.25 : 1; // how often the server sends this player
    if (l && s.t - l.t > this.step * 1.5 + 0.1) this.buf.push({ ...l, t: s.t - this.step }); // standing players are not resent: start moving from where they stood
    this.buf.push(s); if (this.buf.length > 30) this.buf.shift(); }
  dispose() {
    const G = this.G; G.scene.remove(this.char.root);
    if (this.vehicle) { G.vehicles.remove(this.vehicle); this.vehicle = null; }
  }
  sample(rt) {
    const b = this.buf; if (!b.length) return null;
    if (rt <= b[0].t) return b[0];
    for (let i = b.length - 1; i >= 0; i--) {
      if (b[i].t <= rt) {
        const a = b[i], c = b[i + 1]; if (!c) return a;
        const k = (rt - a.t) / Math.max(1e-3, c.t - a.t);
        return { ...a, x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k, z: a.z + (c.z - a.z) * k, yaw: a.yaw + wrap(c.yaw - a.yaw) * k, v: lerpVeh(a.v, c.v, k) };
      }
    }
    return b[b.length - 1];
  }
  update(dt, rt) {
    this.lag = (this.lag || 0) + clamp((this.step || 0.1) * 1.1 - 0.11 - (this.lag || 0), -0.5 * dt, 0.5 * dt); // show distant players a little later so they move smoothly
    const G = this.G, s = this.sample(rt - this.lag); if (!s) return;
    const myInside = G.interiors.key();
    const visible = (s.inside || null) === (myInside || null);
    this.inside = s.inside; this.anim = s.anim; this.speed = s.sp; this.ride = s.ride;
    // vehicle
    const v = s.v;
    if (v && v.length >= 8) {
      const key = v[0] + v[1] + (v[8] || '');
      if (!this.vehicle || this.vehKey !== key) {
        if (this.vehicle) G.vehicles.remove(this.vehicle);
        const q = String(v[8] || '').split('|'), hx = c => /^#[0-9a-f]{6}$/.test(c || '') ? c : undefined; this.vehicle = new Vehicle(G, v[0], hx(v[1]) || '#f4f4f2', { opt: { rim: RIMS.includes(q[0]) ? q[0] : undefined, rimCol: hx(q[1]), tint: TINTS[q[2]] !== undefined ? q[2] : undefined, cabin: hx(q[3]), plate: /^\d{1,6}$/.test(q[4] || '') ? q[4] : undefined, finish: FINISHES[q[5]] ? q[5] : undefined } }); this.vehicle.remote = this; this.vehicle.parked = false; this.vehKey = key;
        G.vehicles.add(this.vehicle);
      }
      const car = this.vehicle;
      car.pos.set(v[2], v[3], v[4]); car.heading = v[5]; car.speed = v[6]; car.steer = v[7]; const fl = v[9] | 0; car.braking = fl & 1; car.signal = fl & 2 ? 1 : fl & 4 ? -1 : 0; car.hazard = !!(fl & 8); car.damage = fl & 32 ? 90 : fl & 16 ? 65 : 0; car.remote = null; car.setDents(typeof v[10] === 'string' ? v[10] : ''); car.remote = this; // the dents the owner's car has
      car.spin += car.speed * dt / car.spec.wr; for (const w of car.wheels) { w.mesh.rotation.x = car.spin; w.piv.rotation.y = w.front ? car.steer : 0; }
      car.lights = G.env.night > 0.3; car.syncMesh(); car.group.visible = visible && G.mode !== 'inside';
      car.seatWorld(_seat); this.pos.set(_seat.x, _seat.y - 0.5, _seat.z); this.yaw = car.heading;
    } else {
      if (this.vehicle) { G.vehicles.remove(this.vehicle); this.vehicle = null; this.vehKey = ''; }
      // passenger in someone's car?
      const host = s.ride ? (s.ride === this.net.me?.id ? G.player.vehicle : this.net.players.get(s.ride)?.vehicle) : null;
      if (host) { const st = host.spec.seat; const c = Math.cos(host.heading), sn = Math.sin(host.heading); const sx = -st[0], moto = host.type === 'moto', sz = st[2] - (moto ? 0.42 : 0); this.pos.set(host.pos.x + sx * c + sz * sn, host.pos.y + st[1] - 0.5, host.pos.z - sx * sn + sz * c); this.yaw = host.heading; this.anim = moto ? 'ride' : 'drive'; this.guest = host; } else this.guest = null;
      if (host) { /* placed on the seat above */ }
      else { this.pos.set(s.x, s.y, s.z); this.yaw = s.yaw; }
    }
    this.root.visible = visible;
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
    const cell = this.anim === 'phone' || this.anim === 'sitphone', mode = this.anim === 'sitphone' ? 'sit' : POSES.has(this.anim) ? this.anim : 'move'; hold(this, cell ? 'phone' : this.anim === 'cart' ? 'cart' : null);
    this.char.update(dt, { mode, speed: mode === 'move' ? this.speed : 0, phone: cell ? 2 : 0, carry: this.anim === 'cart', ...(mode !== 'drive' && mode !== 'ride' ? {} : this.vehicle ? this.vehicle.sit : this.guest ? (this.guest.type === 'moto' ? { pillion: true } : { drop: this.guest.spec.drop }) : {}) });
    // keep name tags readable at distance
    const d = this.pos.distanceTo(G.camera.position);
    const k = clamp(d / 12, 0.45, 7), hy = this.tag.userData.h; this.tag.scale.set(1.9 * k, hy * k, 1);
    this.tag.position.y = 2.25 + (k - 1) * 0.15 + (hy - 0.48) * k * 0.5;
  }
}
const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
function lerpVeh(a, b, k) {
  if (!a || !b || a[0] !== b[0]) return b || a;
  return [a[0], a[1], a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k, a[4] + (b[4] - a[4]) * k, a[5] + wrap(b[5] - a[5]) * k, b[6], b[7], b[8], b[9], b[10]];
}

// the look of the online character is remembered here, so a new offline game starts with the same person
const LOOK_KEY = 'dohalife_look';
export function keepLook(look) { try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); } catch (e) { } }
export function lastLook() { try { const l = JSON.parse(localStorage.getItem(LOOK_KEY)); return l && typeof l === 'object' ? l : null; } catch (e) { return null; } }

// what players named themselves is never translated
const THEIRS = ['name', 'ownerName', 'partnerName', 'by', 'group', 'event', 'bizName'];
function keepAll(m, d) { if (Array.isArray(m)) { for (const q of m) if (q && typeof q === 'object') keepAll(q, d + 1); return; } for (const k in m) { const v = m[k]; if (typeof v === 'string') { if (THEIRS.includes(k) && v && !/^(Public Doha #\d+|Private Doha)$/.test(v)) keep(v); } else if (v && typeof v === 'object' && d < 4) keepAll(v, d + 1); } }

export class Net {
  constructor(G) {
    this.G = G; this.online = false; this.ws = null; this.me = null; this.rid = 0; this.pending = new Map(); this.inflight = 0; this.snap = null;
    this.players = new Map(); this.room = null; this.friends = { list: [], reqs: [], sent: [] }; this.partners = [];
    this.sendT = 0; this.saveT = 0; this.chatOpen = false; this.reconnectT = 0; this.wantRoom = null; this.lastWorld = 0;
    this.token = localStorage.getItem(TOKEN_KEY); this.savedName = localStorage.getItem(NAME_KEY) || '';
    this.initChatDOM();
  }
  get hasToken() { return !!this.token; }

  // ---------- accounts ----------
  async post(what, body) {
    let r; try { r = await fetch('api/' + what, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(what === 'recovery' ? { Authorization: 'Bearer ' + this.token } : {}) }, body: JSON.stringify(body) }); } catch (e) { throw new Error('Cannot reach the game server. Please check your internet.'); }
    let data = {}; try { data = await r.json(); } catch (e) { }
    if (!r.ok) throw new Error(data.error || 'Server error (' + r.status + ')'); return data;
  }
  async newCode(password) { return (await this.post('recovery', { password })).recovery; }
  async auth(mode, name, password, code) {
    const data = await this.post(mode === 'register' ? 'register' : mode === 'reset' ? 'reset' : 'login', { name, password, code });
    this.token = data.token; localStorage.setItem(TOKEN_KEY, data.token); localStorage.setItem(NAME_KEY, data.name);
    return data;
  }
  logout() {
    if (this.token) fetch('api/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + this.token } }).catch(() => { });
    localStorage.removeItem(TOKEN_KEY); this.token = null; this.online = false;
    try { this.ws && this.ws.close(); } catch (e) { }
  }

  // The game can open without the server. Before playing online: wait for the server (free hosting sleeps when nobody
  // plays and needs about a minute), then switch to a newer version of the game if there is one.
  async ready(say) {
    const gone = () => Object.assign(new Error('No internet connection. You can play the offline game, or try again when you are connected.'), { offline: true });
    const slow = setTimeout(() => say('Waking up the server… up to a minute'), 3500), end = Date.now() + 120000;
    try {
      for (let bad = 0; ;) {
        if (!navigator.onLine) throw gone();
        try { const r = await fetch('api/health', { cache: 'no-store', signal: AbortSignal.timeout(80000) }); if (r.ok && (await r.json()).ok) break; } catch (e) { if (++bad > 2) throw gone(); }
        if (Date.now() > end) throw gone(); await new Promise(r => setTimeout(r, 2000));
      }
      if (await newest(true, () => { clearTimeout(slow); say('Updating the game…'); })) await new Promise(r => setTimeout(r, 15000));
    } finally { clearTimeout(slow); }
  }
  connect() {
    return new Promise((resolve, reject) => {
      const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
      let ws;
      try { ws = new WebSocket(url); } catch (e) { reject(new Error('Cannot reach the game server.')); return; }
      this.ws = ws; this._resolve = resolve; this._reject = reject;
      const to = setTimeout(() => { reject(new Error('The game server did not answer.')); try { ws.close(); } catch (e) { } }, 25000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'auth', token: this.token }));
      ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (err) { return; } if (m.t === 'welcome' || m.t === 'autherr') clearTimeout(to); this.onMessage(m); };
      ws.onclose = () => { clearTimeout(to); this.onClose(ws); };
      ws.onerror = () => { };
    });
  }
  onClose(ws) {
    if (ws !== this.ws) return;
    for (const [, p] of this.pending) p({ ok: false, err: 'Connection lost — action not saved.' });
    this.pending.clear(); this.inflight = 0;
    if (this._reject) { this._reject(new Error('Connection to the game server was closed.')); this._reject = null; }
    if (this.online && !this.kicked) {
      this.online = false; this.reconnecting = true;
      this.G.ui.toast('📡 Connection lost — reconnecting…', 4);
      this.clearPlayers();
      setTimeout(() => this.reconnect(), 2000);
    }
  }
  async reconnect() {
    try {
      const welcome = await this.connect();
      this.applyServerState(welcome.st, true);
      if (this.room?.priv) this.send({ t: 'join', code: this.room.code, name: this.room.name, rejoin: true }); else this.join(this.room?.code || 'public');
      this.reconnecting = false;
      this.G.ui.toast('✅ Reconnected');
    } catch (e) {
      if (!this.token) { this.reconnecting = false; this.G.ui.missionBanner('Please log in again', 'Your login expired. Reload the page to log in.', false, true); return; }
      setTimeout(() => this.reconnect(), 5000);
    }
  }
  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  act(a, data = {}) {
    if (!this.online || !this.ws || this.ws.readyState !== 1) return Promise.resolve({ ok: false, err: 'Not connected to the server.' });
    this.sendState(true);
    const rid = ++this.rid; this.inflight++;
    return new Promise(res => { this.pending.set(rid, res); this.send({ t: 'act', rid, a, ...data }); });
  }
  applySnap(p) {
    const S = this.G.state;
    for (const k of PROTECTED) if (p[k] !== undefined) S[k] = p[k];
    if (p.partners) this.partners = p.partners;
    if (S.activeCar && !S.vehicles.some(v => v.id === S.activeCar)) S.activeCar = S.vehicles[0]?.id;
  }
  applyServerState(st, keepSoft) {
    this.applySnap(st);
    if (!keepSoft) Object.assign(this.G.state, st);
  }

  onMessage(m) {
    const G = this.G; keepAll(m, 0);
    switch (m.t) {
      case 'welcome':
        this.me = m.me; this.online = true; this.session = true; this.kicked = false; this.partners = m.partners || []; this.hasCode = m.rec !== false; this.admin = m.admin === true; this.mgr = Array.isArray(m.mgr) ? m.mgr : null;
        G.voice?.onWelcome(m);
        if (this._resolve) { this._resolve(m); this._resolve = null; this._reject = null; }
        break;
      case 'autherr':
        localStorage.removeItem(TOKEN_KEY); this.token = null;
        if (this._reject) { this._reject(new Error('Your login expired. Please log in again.')); this._reject = null; }
        break;
      case 'r': {
        const cb = this.pending.get(m.rid); this.pending.delete(m.rid); this.inflight = Math.max(0, this.inflight - 1);
        if (m.p) this.snap = { ...this.snap, ...m.p }; // big parts are only sent when they changed
        if (this.inflight === 0 && this.snap) { this.applySnap(this.snap); this.snap = null; }
        if (cb) cb(m);
        break;
      }
      case 'p': if (this.inflight === 0) { this.applySnap(m.p); if (m.p.homes) G.homes.sync(); } else this.snap = { ...this.snap, ...m.p }; break;
      case 'room': {
        this.clearPlayers();
        this.room = { code: m.code, name: m.name, priv: m.priv, owner: m.owner };
        for (const p of m.players) this.addPlayer(p);
        this.syncTime(m.time, m.day, m.weather, true); G.cal.sync(m.doha);
        try { const u = new URL(location.href); u.searchParams.set('room', m.code); history.replaceState(null, '', u); } catch (e) { }
        G.ui.toast(`🌐 ${m.priv ? 'Private session' : 'Public session'}: ${m.name} · ${m.players.length + 1} player${m.players.length ? 's' : ''} online`, 5);
        this.chatSys(`You joined ${m.name} (code ${m.code}).`);
        G.ui.refreshPhone?.('online'); G.social.ready = false;
        G.voice?.onRoom();
        break;
      }
      case 'school': G.school?.onState(m); break;
      case 'voices': G.voice?.onList(m); break;
      case 'voice': G.voice?.onState(m); break;
      case 'rtc': G.voice?.onRtc(m); break;
      case 'vreported': G.ui.toast('⚑ Thank you. The admin will read your report.', 4); break;
      case 'pjoin': this.addPlayer(m); G.ui.refreshPhone?.('online'); break;
      case 'pleave': { const r = this.players.get(m.id); if (r) { r.dispose(); this.players.delete(m.id); } if (G.player.rideId === m.id) G.player.stopRide(); G.ui.refreshPhone?.('online'); break; }
      case 'plook': { const r = this.players.get(m.id); if (r) r.setLook(m.look || {}); break; }
      case 'w': {
        const t = performance.now() / 1000; this.lastWorld = t;
        for (const e of m.p) {
          if (e[0] === this.me?.id) continue;
          const r = this.players.get(e[0]); if (!r) continue;
          r.push({ t, x: e[1], y: e[2], z: e[3], yaw: e[4], anim: e[5], sp: e[6], v: e[7], inside: e[8], ride: e[9] });
        }
        if (m.tm !== undefined) this.syncTime(m.tm, m.day, m.wx);
        break;
      }
      case 'chat': this.chatLine(m); break;
      case 'emote': { const r = this.players.get(m.id); if (r) G.ui.bubble(r, GESTURES[m.e]?.[5] || (m.e === 'wave' ? '👋' : '🙂'), 2.5); break; }
      case 'friends': this.friends = { list: m.list, reqs: m.reqs, sent: m.sent }; for (const r of this.players.values()) r.refreshTag(); G.ui.refreshPhone?.('online'); break;
      case 'ev': this.onEvent(m); break;
      case 'err': G.ui.toast('⚠ ' + m.msg, 5); break;
      case 'kick': if (this._reject) { this._reject(new Error(m.reason || 'You were disconnected.')); this._reject = null; break; } this.kicked = true; this.online = false; G.ui.missionBanner('Disconnected', m.reason || 'You were disconnected.', false, true); break;
      case 'rooms': this.roomList = m.list; G.ui.refreshPhone?.('online'); break;
    }
  }
  onEvent(m) {
    const G = this.G, r = this.players.get(m.from);
    switch (m.kind) {
      case 'home': case 'knock': case 'homeOpen': case 'homeNo': case 'homeInvite': case 'homeBye': G.homes.onEvent(m); break;
      case 'camp': G.goals.onEvent(m); break;
      case 'pull': case 'admin': case 'mgr': G.admin.onEvent(m); break;
      case 'carOffer': case 'carSold': G.cars.onEvent(m); break;
      case 'msg': case 'social': case 'groupInvite': case 'eventNew': case 'eventYes': case 'eventOff': case 'eventHere': case 'transfer': case 'shake': case 'shakeGo': case 'shakeNo': G.social.onEvent(m); break;
      case 'gift': G.ui.toast(`🎁 ${m.name} gave you ${fmtQAR(m.amt)}. Say JazakAllahu khayran!`, 5); G.ui.moneyPop(m.amt); G.audio.cash(); break;
      case 'greet': if (r) G.ui.bubble(r, 'As-salamu alaykum!', 3); G.ui.toast(`👋 ${m.name} greets you: "As-salamu alaykum!" — press E near them to reply.`, 4); break;
      case 'help': G.ui.toast(`🤝 ${m.name} ${m.what === 'water' ? 'gave you water' : m.what === 'up' ? 'helped you up' : m.what === 'repair' ? 'fixed your car' : 'helped you'}. Alhamdulillah!`, 5);
        if (m.what === 'water') G.eco.addItem('water'); if (m.what === 'up') { G.state.health = Math.max(G.state.health, 60); } if (m.what === 'repair' && G.player.vehicle) G.player.vehicle.damage = Math.min(30, G.player.vehicle.damage); break;
      case 'rideReq': G.ui.notify(`🚗 ${esc(m.name)} would like to ride in your car.`, [['Accept', () => { this.send({ t: 'rideAns', to: m.from, ok: true }); this.act('help', { to: m.from, kind: 'ride' }).then(r => { if (r.ok) G.quests?.emit('mp:help'); }); }], ['Decline', () => this.send({ t: 'rideAns', to: m.from, ok: false })]], 20); break;
      case 'rideAns': if (m.ok) G.player.startRide(m.from); else G.ui.toast(`${m.name} can't give you a ride right now.`); break;
      case 'friendReq': G.ui.notify(`👥 ${esc(m.name)} sent you a friend request.`, [['Accept', () => this.send({ t: 'friendAns', id: m.from, ok: true })], ['Decline', () => this.send({ t: 'friendAns', id: m.from, ok: false })]], 30); break;
      case 'invite': G.ui.notify(`📨 ${esc(m.name)} invites you to join "${esc(m.room)}".`, [['Join', () => this.join(m.code)], ['Not now', null]], 40); break;
      case 'bizInvite': G.ui.notify(`🤝 ${esc(m.name)} offers you a 30% partnership in ${esc(m.bizName)} for ${fmtQAR(m.stake)} (you receive 30% of its daily profit).`, [['Accept', () => this.act('bizjoin', { from: m.from, biz: m.biz }).then(r => { if (r.ok) { G.ui.missionBanner('🤝 Business partners', `You now co-own ${m.bizName} with ${m.name}.`, true); G.quests?.emit('bizpartner'); } else G.ui.toast('⚠ ' + r.err); })], ['Decline', null]], 60); break;
      case 'bizJoined': G.ui.missionBanner('🤝 New partner', `${m.name} joined ${m.bizName} as your partner.`, true); G.quests?.emit('bizpartner'); break;
    }
  }

  // ---------- rooms ----------
  join(code, create = false, name) { this.send({ t: 'join', code: code || 'public', create, name }); }
  inviteLink() { const u = new URL(location.origin + location.pathname); if (this.room) u.searchParams.set('room', this.room.code); return u.toString(); }
  isFriend(id) { return this.friends.list.some(f => f.id === id); }
  addPlayer(info) { if (info.id === this.me?.id || this.players.has(info.id)) return; this.players.set(info.id, new Remote(this, info)); }
  clearPlayers() { for (const r of this.players.values()) r.dispose(); this.players.clear(); }
  syncTime(tm, day, wx, force) {
    const S = this.G.state;
    if (typeof tm === 'number') { const d = tm - (S.time % 1440); if (force || Math.abs(d) > 3) { if ((d % 1440 + 1440) % 1440 > 720 && this.G.prayer.lastMin !== null) this.G.prayer.lastMin = Math.floor(tm) - 1; S.time = tm; } } // the clock went back: do not call all the prayers in between
    if (wx && (force || this.G.sky.target !== wx)) this.G.sky.setWeather(wx, !!force);
  }
  nearby(r, opts = {}) {
    const G = this.G, P = G.player, me = P.vehicle ? P.vehicle.pos : P.pos;
    const myInside = G.interiors.key();
    const out = [];
    for (const p of this.players.values()) {
      if (!p.buf.length) continue;
      if ((p.inside || null) !== (myInside || null)) { if (!(opts.anyInside && p.inside && p.inside === myInside)) continue; }
      if (opts.veh && !p.vehicle && !p.ride) continue;
      if (Math.hypot(p.pos.x - me.x, p.pos.z - me.z) <= r) out.push(p);
    }
    return out;
  }

  // ---------- per-frame ----------
  sendState(force) {
    const G = this.G, P = G.player; if (!this.online || !P) return;
    const v = P.vehicle && P.state === 'drive' ? P.vehicle : null;
    const msg = { t: 's', p: [+P.pos.x.toFixed(2), +P.pos.y.toFixed(2), +P.pos.z.toFixed(2)], y: +P.yaw.toFixed(3), a: P.state === 'foot' ? (P.cartOn && (P.lastAnim?.mode || 'move') === 'move' ? 'cart' : P.lastAnim?.mode || 'move') : P.state === 'drive' ? (v && v.type === 'moto' ? 'ride' : 'drive') : (P.lastAnim?.mode || P.busyMode || 'move'), sp: +(P.speedH || 0).toFixed(2),
      v: v ? [v.model.id, v.color, +v.pos.x.toFixed(2), +v.pos.y.toFixed(2), +v.pos.z.toFixed(2), +v.heading.toFixed(3), +v.speed.toFixed(2), +v.steer.toFixed(3), [v.opt.rim || '', v.opt.rimCol || '', v.opt.tint || '', v.opt.cabin || '', v.opt.plate || '', v.opt.finish || ''].join('|'), (v.braking ? 1 : 0) + (v.signal === 1 ? 2 : v.signal === -1 ? 4 : 0) + (v.hazard ? 8 : 0) + (v.damage >= 85 ? 32 : v.damage >= 60 ? 16 : 0), ...(v.dentStr() ? [v.dentStr()] : [])] : 0,
      i: G.interiors.key(), rd: P.state === 'ride' ? P.rideId : 0 };
    if (P.state === 'ride') msg.a = 'drive'; else if (P.texting) msg.a = msg.a === 'move' ? 'phone' : msg.a === 'sit' ? 'sitphone' : msg.a;
    this.send(msg);
    void force;
  }
  saveSoft() { if (!this.online) return; this.G.eco.capturePositions(); this.send({ t: 'save', s: this.G.eco.softState() }); }
  sendLook() { keepLook(this.G.state.look); this.send({ t: 'save', s: { look: this.G.state.look, created: true }, look: true }); }

  update(dt) {
    const G = this.G;
    if (!this.online) { for (const r of this.players.values()) r.update(dt, performance.now() / 1000 - 0.15); return; }
    this.sendT += dt; if (this.sendT > 0.1) { this.sendT = 0; this.sendState(); }
    this.saveT += dt; if (this.saveT > 12) { this.saveT = 0; this.saveSoft(); }
    const rt = performance.now() / 1000 - 0.15;
    for (const r of this.players.values()) r.update(dt, rt);
    // gentle push so players don't overlap on foot
    const P = G.player;
    if (P.state === 'foot') for (const r of this.players.values()) {
      if (!r.root.visible || r.vehicle || r.ride) continue;
      const dx = P.pos.x - r.pos.x, dz = P.pos.z - r.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.65 && d > 1e-3) { P.pos.x += dx / d * (0.65 - d); P.pos.z += dz / d * (0.65 - d); }
    }
  }

  // ---------- chat ----------
  initChatDOM() {
    this.chatEl = document.getElementById('chat'); this.chatLog = document.getElementById('chatlog'); this.chatIn = document.getElementById('chatinput');
    if (!this.chatIn) return;
    this.chatIn.addEventListener('blur', () => { if (this.chatOpen && this.G.input.touch.on) this.closeChat(); });
    this.chatIn.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') { const t = this.chatIn.value.trim(); if (t) this.send({ t: 'chat', text: t.slice(0, 160) }); this.closeChat(); e.preventDefault(); }
      else if (e.key === 'Escape') { this.closeChat(); e.preventDefault(); }
    });
  }
  openChat() {
    if (!this.online || !this.chatIn) { this.G.ui.toast('💬 Chat is available when playing online.'); return; }
    this.chatOpen = true; this.chatEl.classList.add('open'); this.chatIn.value = ''; this.G.input.enabled = false; this.G.input.keys.clear(); this.G.input.unlock();
    if (this.G.input.touch.on) this.chatIn.focus(); else setTimeout(() => this.chatIn.focus(), 0);
  }
  closeChat() {
    this.chatOpen = false; this.chatEl.classList.remove('open'); this.chatIn.blur(); this.G.input.keys.clear(); this.G.input.enabled = true;
    if (!this.G.ui.modalOpen) this.G.input.lock();
  }
  chatLine(m) {
    if (!this.chatLog) return;
    const d = document.createElement('div'); d.className = 'cl' + (m.sys ? ' sys' : '');
    if (m.sys) d.textContent = m.text;
    else { d.setAttribute('translate', 'no'); const b = document.createElement('b'); b.textContent = m.name + ': '; if (this.isFriend(m.id)) b.className = 'fr'; d.appendChild(b); d.appendChild(document.createTextNode(m.text)); }
    this.chatLog.appendChild(d); while (this.chatLog.children.length > 40) this.chatLog.firstChild.remove();
    this.chatLog.scrollTop = 1e9; d.dataset.t = Date.now();
    if (!m.sys) { const r = this.players.get(m.id); if (r) this.G.ui.bubble(r, m.text, 5, true); if (m.id !== this.me?.id) this.G.audio.click(); }
  }
  chatSys(text) { this.chatLine({ sys: true, text }); }
}
export { esc };
