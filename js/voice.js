// Voice chat. The sound goes straight from one player's browser to the other's (WebRTC, Opus, echo cancelling and noise
// suppression by the browser); the game server only passes the connection messages and says who has voice chat on.
// You hear players near you (louder when closer, from their side), everybody in the same classroom of the school, and
// nobody behind a closed classroom door. A teacher can mute students during a class: their microphone stops sending and
// every other player's game also keeps them silent. Everybody can mute a player only for themselves and report them.
import * as THREE from 'three';
import { clamp } from './util.js';

const NEAR = 32, FAR = 42, MAXP = 8, GATHER = 2500;
const isClass = z => /^c\d$/.test(z || '');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let ICON = null;
function speakIcon() {
  if (ICON) return ICON; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = 'rgba(31,170,89,0.92)'; x.beginPath(); x.arc(32, 32, 28, 0, Math.PI * 2); x.fill(); x.fillStyle = '#fff';
  x.beginPath(); x.roundRect(24, 12, 16, 26, 8); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 4; x.beginPath(); x.arc(32, 32, 13, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke(); x.fillRect(30, 45, 4, 8);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return ICON = new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true, fog: false });
}

export class Voice {
  constructor(G) {
    Object.assign(this, { G, on: false, mic: false, stream: null, track: null, ctx: null, master: null, peers: new Map(), states: new Map(), tries: new Map(), hiAt: new Map(),
      ice: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }], t: 0, sent: '', perm: '', speaking: false, failed: new Set() });
    try { this.block = new Set(JSON.parse(localStorage.getItem('dl_vblock') || '[]')); } catch (e) { this.block = new Set(); }
    this.hud = document.createElement('div'); this.hud.id = 'voiceHud'; this.hud.className = 'hidden'; document.getElementById('hud')?.appendChild(this.hud);
    this.hud.onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; if (b.dataset.v === 'mic') this.key(); else G.ui.openPhone('settings'); };
    const wake = () => { if (this.ctx?.state === 'suspended') this.ctx.resume(); };
    addEventListener('pointerdown', wake); addEventListener('keydown', wake);
  }
  get me() { return this.G.net?.me?.id; }
  get muted() { return !!this.G.school?.mutedNow(this.me); }
  get talking() { return this.on && this.mic && !!this.track && !this.muted; }

  // ---------- switching on and off ----------
  async enable(fromSettings) {
    const G = this.G;
    if (!G.net?.online) { G.ui.toast('Voice chat needs the online game, with other players.', 5); return false; }
    if (!window.RTCPeerConnection) { G.ui.toast('This browser cannot do voice chat. Try Chrome, Edge, Safari or Firefox.', 6); return false; }
    if (!this.ctx) { const A = window.AudioContext || window.webkitAudioContext; this.ctx = new A({ latencyHint: 'interactive' }); this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination); this.setVol(); }
    this.ctx.resume?.();
    this.on = true; G.state.settings.voice = true; this.sendState(); this.renderHud(); this.retag();
    if (!this.track) await this.getMic(fromSettings); else { this.mic = true; this.applyMic(); }
    return true;
  }
  disable() {
    const G = this.G; for (const id of [...this.peers.keys()]) this.close(id);
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    this.stream = this.track = null; this.mic = false; this.on = false; this.speaking = false; G.state.settings.voice = false; this.sendState(); this.renderHud(); this.retag();
  }
  async getMic(quiet) {
    const G = this.G;
    if (!navigator.mediaDevices?.getUserMedia) { this.perm = 'insecure'; G.ui.toast('🎙 The microphone only works on a secure (https) page. You can still hear other players.', 6); this.renderHud(); return; }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      if (!this.on) { for (const t of this.stream.getTracks()) t.stop(); this.stream = null; return; }
      this.track = this.stream.getAudioTracks()[0]; this.perm = 'ok'; this.mic = true;
      const src = this.ctx.createMediaStreamSource(this.stream); this.myAn = this.ctx.createAnalyser(); this.myAn.fftSize = 512; src.connect(this.myAn);
      for (const p of this.peers.values()) p.sender?.replaceTrack(this.track).catch(() => { });
      this.track.onended = () => { this.track = null; this.mic = false; this.applyMic(); };
      this.applyMic(); if (!quiet) G.ui.toast(G.ui.touch ? '🎙 Voice chat is on. Players near you can hear you. Tap the microphone button to switch it off.' : '🎙 Voice chat is on. Players near you can hear you. Press K to switch your microphone off.', 6);
    } catch (e) {
      this.perm = e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'blocked' : e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? 'none' : 'error'; this.mic = false;
      G.ui.toast(this.perm === 'blocked' ? '🎙 The microphone is blocked. You can still hear other players. To talk, allow the microphone for this page (the icon next to the address).' : this.perm === 'none' ? '🎙 No microphone was found. You can still hear other players.' : '🎙 The microphone could not start. You can still hear other players.', 7);
      this.applyMic();
    }
  }
  key() {
    if (!this.on) { this.enable(); return; }
    if (!this.track) { this.getMic(); return; }
    if (this.muted && !this.mic) { this.G.ui.toast('🔇 Your teacher muted your microphone for this class.', 4); }
    this.mic = !this.mic; this.applyMic(); if (!this.muted) this.G.ui.toast(this.mic ? '🎤 Microphone on' : '🔇 Microphone off', 2);
  }
  applyMic() { if (this.track) this.track.enabled = this.talking; this.sendState(); this.renderHud(); }
  sendState() {
    const G = this.G, k = this.on + ':' + this.talking; if (!G.net?.online || k === this.sent) return;
    this.sent = k; G.net.send({ t: 'voice', on: this.on, mic: this.talking });
  }
  setVol() { if (this.master) this.master.gain.value = clamp(this.G.state.settings.voiceVol ?? 0.8, 0, 1.5); }

  // ---------- what the server says ----------
  onWelcome(m) { if (Array.isArray(m.ice) && m.ice.length) this.ice = m.ice; }
  onRoom() { for (const id of [...this.peers.keys()]) this.close(id); this.states.clear(); this.sent = ''; this.failed.clear(); this.sendState(); this.renderHud(); if (this.G.state.settings.voice && !this.on) this.enable(); }
  onList(m) { for (const [id, on, mic] of m.list || []) this.states.set(id, { on, mic }); this.retag(); }
  onState(m) {
    if (m.on) this.states.set(m.id, { on: m.on, mic: m.mic }); else { this.states.delete(m.id); this.close(m.id); }
    this.G.net.players.get(m.id)?.refreshTag();
  }
  retag() { for (const r of this.G.net?.players?.values() || []) r.refreshTag(); }
  async onRtc(m) {
    const id = m.from, d = m.d || {}; if (!this.on) return;
    try {
      if (d.k === 'hi') { if (!this.peers.has(id) && this.me < id) this.call(id); return; }
      if (d.k === 'bye') { this.close(id); return; }
      if (d.k === 'offer') {
        this.close(id); const p = this.peer(id, false);
        await p.pc.setRemoteDescription({ type: 'offer', sdp: d.sdp }); this.flush(p);
        const tc = p.pc.getTransceivers().find(t => t.receiver.track?.kind === 'audio'); if (tc) { tc.direction = 'sendrecv'; p.sender = tc.sender; if (this.track) await tc.sender.replaceTrack(this.track); }
        await p.pc.setLocalDescription(await p.pc.createAnswer()); await this.gathered(p.pc);
        this.flush(p); this.sendDesc(p, 'answer');
      }
      if (d.k === 'answer') { const p = this.peers.get(id); if (p && p.pc.signalingState === 'have-local-offer') { await p.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }); this.flush(p); } }
      if (d.k === 'cand' && d.c) { const p = this.peers.get(id); if (p) { if (p.pc.remoteDescription) p.pc.addIceCandidate(d.c).catch(() => { }); else p.q.push(d.c); } }
    } catch (e) { console.warn('voice', e); this.close(id); }
  }

  // ---------- connections ----------
  peer(id, offer) {
    const pc = new RTCPeerConnection({ iceServers: this.ice, bundlePolicy: 'max-bundle' }), p = { id, pc, sender: null, t0: performance.now(), level: 0, speak: 0, offer, q: [], sent: false, ok: false, lost: 0 };
    // addresses found after the offer or answer was sent follow it one by one, so a slow network still connects
    pc.onicecandidate = e => { if (e.candidate && p.sent && this.peers.get(id) === p) this.G.net.send({ t: 'rtc', to: id, d: { k: 'cand', c: e.candidate.toJSON() } }); };
    pc.ontrack = e => this.hear(p, e.streams[0] || new MediaStream([e.track]));
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState, now = performance.now(); if (s === 'connected') { p.ok = true; p.lost = 0; this.failed.delete(id); this.tries.delete(id); }
      if (s === 'disconnected' && p.ok) p.lost ||= now; // a short break of the network: the browser usually reconnects by itself
      if (s === 'failed' || s === 'closed') { if (s === 'failed') { if (p.ok) this.tries.set(id, now + 2000); else { this.failed.add(id); this.tries.set(id, now + 15000); } } if (this.peers.get(id) === p) this.close(id); }
    };
    this.peers.set(id, p); return p;
  }
  async call(id) {
    const p = this.peer(id, true), tc = p.pc.addTransceiver('audio', { direction: 'sendrecv' }); p.sender = tc.sender;
    try {
      if (this.track) await tc.sender.replaceTrack(this.track);
      await p.pc.setLocalDescription(await p.pc.createOffer()); await this.gathered(p.pc);
      this.sendDesc(p, 'offer');
    } catch (e) { console.warn('voice', e); this.close(id); }
  }
  sendDesc(p, k) { if (this.peers.get(p.id) !== p) return; p.sent = true; this.G.net.send({ t: 'rtc', to: p.id, d: { k, sdp: p.pc.localDescription.sdp } }); }
  flush(p) { for (const c of p.q.splice(0)) p.pc.addIceCandidate(c).catch(() => { }); }
  gathered(pc) { // the addresses are sent with the offer and the answer, in one message each
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise(res => { const t = setTimeout(res, GATHER); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } }); });
  }
  hear(p, stream) {
    const c = this.ctx; if (!c || p.src) return;
    p.el = new Audio(); p.el.srcObject = stream; p.el.muted = true; p.el.play().catch(() => { }); // Chrome only hands the sound to Web Audio while an element plays it
    p.src = c.createMediaStreamSource(stream); p.gain = c.createGain(); p.gain.gain.value = 0; p.pan = c.createStereoPanner ? c.createStereoPanner() : null; p.an = c.createAnalyser(); p.an.fftSize = 512;
    p.src.connect(p.an); p.src.connect(p.gain); (p.pan ? (p.gain.connect(p.pan), p.pan) : p.gain).connect(this.master);
  }
  close(id) {
    const p = this.peers.get(id); if (!p) return; this.peers.delete(id);
    try { p.pc.close(); } catch (e) { } try { p.src?.disconnect(); p.gain?.disconnect(); p.pan?.disconnect(); } catch (e) { } if (p.el) { p.el.srcObject = null; }
    const r = this.G.net?.players?.get(id); if (r?.vIcon) r.vIcon.visible = false;
  }

  // ---------- who hears whom ----------
  gainFor(r) {
    const G = this.G, S = G.school, P = G.player.pos; if (this.block.has(r.id) || S?.mutedNow(r.id) || !this.states.get(r.id)?.mic) return 0;
    const d = Math.hypot(r.pos.x - P.x, r.pos.z - P.z) + Math.abs(r.pos.y - P.y), fall = R => clamp(1 - (d - 2) / (R - 2), 0, 1) ** 1.6;
    if (S?.here) {
      const a = S.zoneAt(P.x, P.z), b = S.zoneAt(r.pos.x, r.pos.z);
      if (a === b && isClass(a)) return 1; // everybody in the same classroom
      if (isClass(a) || isClass(b)) return S.doorOpen(isClass(a) ? a : b) ? 0.4 * fall(24) : 0;
    }
    return fall(G.mode === 'inside' ? 18 : 26);
  }
  update(dt) {
    const G = this.G; if (!this.on) return;
    if (!G.net?.online) { if (this.peers.size) for (const id of [...this.peers.keys()]) this.close(id); return; }
    // a teacher's mute arrives with the school state; the microphone follows it at once
    if (this.track && this.track.enabled !== this.talking) this.applyMic();
    const cam = G.camera, rx = cam.matrixWorld.elements[0], rz = cam.matrixWorld.elements[2], P = G.player.pos, now = performance.now(), ct = this.ctx.currentTime;
    for (const p of this.peers.values()) {
      const r = G.net.players.get(p.id); if (!r) { this.close(p.id); continue; }
      if (p.gain) { const g = this.gainFor(r); p.gain.gain.setTargetAtTime(g, ct, 0.08); if (p.pan) { const dx = r.pos.x - P.x, dz = r.pos.z - P.z, l = Math.hypot(dx, dz) || 1; p.pan.pan.setTargetAtTime(g >= 1 ? 0 : clamp((dx * rx + dz * rz) / l, -1, 1) * 0.7, ct, 0.1); } p.heard = g; }
      if (p.an) { const b = p.buf ||= new Uint8Array(p.an.fftSize); p.an.getByteTimeDomainData(b); let s = 0; for (let i = 0; i < b.length; i += 4) { const v = (b[i] - 128) / 128; s += v * v; } p.level = Math.sqrt(s / (b.length / 4)); if (p.level > 0.03) p.speak = now; }
      const on = now - p.speak < 350 && (p.heard || 0) > 0.01; if (!r.vIcon && on) { r.vIcon = new THREE.Sprite(speakIcon()); r.vIcon.scale.set(0.34, 0.34, 1); r.vIcon.renderOrder = 6; }
      if (r.vIcon) { if (r.vIcon.parent !== r.root) r.root.add(r.vIcon); r.vIcon.position.y = (r.tag?.position.y || 2.25) + (r.tag?.scale.y || 0.48) * 0.5 + 0.22; r.vIcon.visible = on; }
    }
    if (this.myAn) { const b = this.myBuf ||= new Uint8Array(this.myAn.fftSize); this.myAn.getByteTimeDomainData(b); let s = 0; for (let i = 0; i < b.length; i += 4) { const v = (b[i] - 128) / 128; s += v * v; } const sp = this.talking && Math.sqrt(s / (b.length / 4)) > 0.03; if (sp) this.spokeAt = now; const was = this.speaking; this.speaking = now - (this.spokeAt || 0) < 300; if (was !== this.speaking) this.hud.classList.toggle('talk', this.speaking); }
    this.t -= dt; if (this.t > 0) return; this.t = 0.5;
    // connect to the nearest players who have voice chat on, in the same place; let go of those who walked away
    const k = G.interiors.key() || null, near = [];
    for (const r of G.net.players.values()) {
      if (!this.states.get(r.id)?.on || !r.buf.length || (r.inside || null) !== k) { if (this.peers.has(r.id)) this.close(r.id); continue; }
      const d = Math.hypot(r.pos.x - P.x, r.pos.z - P.z), cls = G.school?.here && isClass(G.school.zoneAt(P.x, P.z)) && G.school.zoneAt(P.x, P.z) === G.school.zoneAt(r.pos.x, r.pos.z);
      if (d > FAR && !cls) { if (this.peers.has(r.id)) { this.close(r.id); this.G.net.send({ t: 'rtc', to: r.id, d: { k: 'bye' } }); } continue; }
      if (d < NEAR || cls) near.push([cls ? 0 : d, r.id]);
    }
    near.sort((a, b) => a[0] - b[0]);
    for (const [, id] of near.slice(0, MAXP)) {
      if (this.peers.has(id) || (this.tries.get(id) || 0) > now) continue;
      if (this.me < id) { this.tries.set(id, now + 6000); this.call(id); }
      else if ((this.hiAt.get(id) || 0) < now) { this.hiAt.set(id, now + 6000); G.net.send({ t: 'rtc', to: id, d: { k: 'hi' } }); }
    }
    for (const p of this.peers.values()) {
      if (!p.ok && now - p.t0 > 20000) { this.failed.add(p.id); this.tries.set(p.id, now + 15000); this.close(p.id); } // never connected: the networks block a direct link
      else if (p.ok && p.lost && p.pc.connectionState !== 'connected' && now - p.lost > 12000) { this.tries.set(p.id, now + 2000); this.close(p.id); } // lost for a while: connect again
    }
    this.renderHud();
  }

  // ---------- on the screen ----------
  renderHud() {
    const G = this.G, show = !!G.net?.online; this.hud.classList.toggle('hidden', !show); if (!show) return;
    const n = [...this.peers.values()].filter(p => p.pc.connectionState === 'connected' && (p.heard || 0) > 0.01).length;
    const ic = !this.on ? '🎙' : this.talking ? '🎤' : '🔇', t = !this.on ? 'Voice chat off' : this.muted ? 'Muted by the teacher' : !this.track ? (this.perm === 'blocked' ? 'Microphone blocked' : 'Listening only') : this.mic ? 'Microphone on' : 'Microphone off';
    const h = `<button data-v="mic" class="${this.talking ? 'on' : ''}"><b>${ic}</b> <span>${t}</span> <kbd class="keyonly">K</kbd></button>${this.on ? `<button data-v="set">🔊 ${n}</button>` : ''}`;
    if (h !== this._h) { this._h = h; this.hud.innerHTML = G.ui.tt ? G.ui.tt(h) : h; }
  }
  card() {
    const G = this.G, s = G.state.settings, on = this.on, list = [...this.states.keys()].map(id => G.net.players.get(id)).filter(Boolean);
    const st = !G.net?.online ? 'Voice chat needs the online game, with other players.' : !on ? 'Voice chat is off. Nobody can hear you and you hear nobody.' : !this.track ? (this.perm === 'blocked' ? 'You can hear other players. The microphone is blocked: allow it for this page (the icon next to the address) to talk.' : 'You can hear other players. No microphone is working.') : this.muted ? 'Your teacher muted your microphone for this class.' : this.mic ? 'Players near you and in your classroom can hear you.' : 'Your microphone is off. You can still hear other players.';
    const rows = list.map(r => { const p = this.peers.get(r.id), c = p?.pc.connectionState === 'connected', b = this.block.has(r.id), v = this.states.get(r.id);
      return `<div class="vrow"><span translate="no">${esc(r.name)}</span> <small>${c ? (p.heard > 0.01 ? '🔊' : '🔈') : this.failed.has(r.id) ? '⚠' : '·'} ${v?.mic ? '🎤' : '🔇'}</small><span class="vbtns"><button class="btn ghost" data-vblock="${r.id}">${b ? 'Hear again' : 'Mute for me'}</button><button class="btn ghost" data-vreport="${r.id}">Report</button></span></div>`; }).join('');
    return `<div class="card voicecard"><h3>🎙 Voice chat</h3><p class="sub">${st}</p><div class="btns"><button class="btn ${on ? 'ghost' : ''}" data-voice="onoff">${on ? 'Turn voice chat off' : 'Turn voice chat on'}</button>${on ? `<button class="btn ghost" data-voice="mic">${this.track && this.mic ? 'Switch the microphone off' : 'Switch the microphone on'}</button>` : ''}</div>
      <label class="set">Voice volume <input type="range" data-set="voiceVol" min="0" max="1.5" step="0.05" value="${s.voiceVol ?? 0.8}"></label>
      ${on ? (rows ? `<p class="sub">Players with voice chat on in this session:</p>${rows}` : '<p class="sub">Nobody else in this session has voice chat on right now.</p>') : ''}
      ${on && this.failed.size ? '<p class="sub">⚠ Some players could not be reached. Their network may need a relay (TURN) server.</p>' : ''}</div>`;
  }
  bind(m) {
    const G = this.G, again = () => { if (G.ui.tab === 'settings') G.ui.openPhone('settings'); };
    m.querySelectorAll('[data-voice]').forEach(b => b.onclick = async () => { if (b.dataset.voice === 'onoff') { if (this.on) this.disable(); else await this.enable(true); } else this.key(); again(); });
    m.querySelectorAll('[data-vblock]').forEach(b => b.onclick = () => { const id = +b.dataset.vblock; if (this.block.has(id)) this.block.delete(id); else this.block.add(id); localStorage.setItem('dl_vblock', JSON.stringify([...this.block])); again(); });
    m.querySelectorAll('[data-vreport]').forEach(b => b.onclick = () => this.report(+b.dataset.vreport));
  }
  report(id) {
    const G = this.G, r = G.net.players.get(id); if (!r) return; const send = why => { G.net.send({ t: 'vreport', who: id, why }); G.ui.closeAll(); };
    G.ui.menu({ title: '⚑ Report ' + r.name, subtitle: 'The admin reads every report. You can also mute this player only for you.', items: [
      { label: '🤬 Bad words', action: () => send('words') }, { label: '📢 Shouting or loud noise', action: () => send('noise') },
      { label: '😠 Bullying or insults', action: () => send('bully') }, { label: '❔ Something else', action: () => send('other') }] });
  }
}
