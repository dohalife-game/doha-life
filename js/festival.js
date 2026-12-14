// What the city looks like on special days. Ramadan: the iftar tent at the Grand Mosque, the iftar cannon in Souq Waqif and
// crescent lights in the streets. Eid: crescent lights and fireworks. National Day: flags in the streets and fireworks.
// Which day it is comes from calendar.js; the same evening looks the same for all players of a session.
import * as THREE from 'three';
import { PRAYERS } from './config.js';
import { Props } from './props.js';
import { Colliders } from './geo.js';
import { randomLook } from './character.js';
import { fmtTime, mulberry32 } from './util.js';

const SHOW = [20 * 60, 21 * 60 + 30]; // fireworks, minutes of the game day
const SHELLS = 12, SPARKS = 260;

// many coloured parts -> one geometry. part: [geometry, colour, x, y, z, ry, rx, rz]
function model(parts) {
  const p = [], n = [], c = [], col = new THREE.Color(), m = new THREE.Matrix4(), e = new THREE.Euler();
  for (const [geo, hex, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m.makeRotationFromEuler(e.set(rx, ry, rz, 'YXZ')).setPosition(x, y, z));
    for (const v of g.attributes.position.array) p.push(v); for (const v of g.attributes.normal.array) n.push(v); col.set(hex); for (let k = 0; k < g.attributes.position.count; k++) c.push(col.r, col.g, col.b); g.dispose();
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeBoundingSphere(); return g;
}
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), Y = (a, b, h, s = 12, open = false) => new THREE.CylinderGeometry(a, b, h, s, 1, open);
const glowTex = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };

export class Festival {
  constructor(G) {
    this.G = G; this.key = ''; this.t = 0; this.guests = []; this.puffs = []; this.tent = this.gun = this.fw = null;
    const W = G.world, p = W.pois.find(q => q.id === 'poi37'), s = W.at('souqc'), r = p.rot || 0;
    this.tentAt = { x: p.x + Math.sin(r) * 11.5 + Math.cos(r) * 21, z: p.z + Math.cos(r) * 11.5 - Math.sin(r) * 21, rot: r };
    const g = W.freeSpot(s.x, s.z); this.gunAt = { x: g.x, z: g.z, rot: 2.5 };
  }
  get ramadan() { return this.G.cal.ramadan; }
  local(o, x, z) { const c = Math.cos(o.rot), s = Math.sin(o.rot); return [o.x + x * c + z * s, o.z - x * s + z * c]; }

  // ---------- building ----------
  makeTent() {
    const G = this.G, o = this.tentAt, parts = [], cloth = [], trim = [], lamp = [], red = '#8c1d2f', cream = '#f1e6cf';
    this.tables = []; this.seats = [];
    for (let k = -1; k <= 1; k++) {
      const x = k * 6.6;
      cloth.push([new THREE.ConeGeometry(4.75, 1.9, 4, 1, true), '#fbf7ec', x, 3.75, 0, Math.PI / 4]);
      for (const [dx, dz, w, d] of [[0, 3.35, 6.72, 0.03], [0, -3.35, 6.72, 0.03], [3.35, 0, 0.03, 6.72], [-3.35, 0, 0.03, 6.72]]) { trim.push([B(w, 0.34, d), red, x + dx, 2.64, dz]); trim.push([B(w === 0.03 ? 0.035 : w, 0.05, d === 0.03 ? 0.035 : d), '#d9b45a', x + dx, 2.5, dz]); }
      parts.push([B(6.2, 0.03, 6.2), red, x, 0.03, 0], [B(5.8, 0.035, 5.8), cream, x, 0.03, 0], [B(5.5, 0.04, 5.5), red, x, 0.03, 0], [new THREE.CylinderGeometry(0.9, 0.9, 0.045, 8), cream, x, 0.03, 0], [new THREE.CylinderGeometry(0.75, 0.75, 0.05, 8), '#1f3a5a', x, 0.03, 0], [Y(0.03, 0.05, 0.4, 6), '#d9b45a', x, 4.85, 0], [new THREE.SphereGeometry(0.07, 8, 6), '#d9b45a', x, 5.08, 0]);
      for (const tz of [-1.35, 1.35]) { // a low table with food, places on both sides
        parts.push([B(4.6, 0.05, 0.7), '#7a5331', x, 0.36, tz], [B(4.3, 0.012, 0.5), '#f6f1e4', x, 0.392, tz]); for (const q of [-2, 2]) parts.push([B(0.08, 0.3, 0.6), '#5d3d22', x + q, 0.19, tz]);
        this.tables.push([x, tz]);
        parts.push([Y(0.27, 0.2, 0.05, 18), '#c9ccd0', x, 0.425, tz], [new THREE.SphereGeometry(0.22, 14, 6, 0, 6.3, 0, 1.2).scale(1, 0.5, 1), '#d89a3a', x, 0.44, tz], [new THREE.SphereGeometry(0.09, 8, 5), '#8a4a20', x + 0.04, 0.53, tz]);
        for (let i = 0; i < 4; i++) { const q = x - 1.8 + i * 1.2 + (i > 1 ? 0 : 0); parts.push([Y(0.09, 0.06, 0.05, 10), '#e9e2d0', q, 0.425, tz - 0.12], [new THREE.SphereGeometry(0.065, 8, 5).scale(1, 0.6, 1), '#4a2412', q, 0.45, tz - 0.12], [Y(0.032, 0.035, 0.2, 8), '#a9d3e6', q + 0.22, 0.5, tz + 0.1], [Y(0.018, 0.018, 0.03, 8), '#2b6fb0', q + 0.22, 0.615, tz + 0.1], [Y(0.035, 0.03, 0.09, 8), '#f3f3f0', q - 0.16, 0.445, tz + 0.12]); }
        for (const [a, yaw] of [[-0.78, 0], [0.78, Math.PI]]) for (let i = 0; i < 3; i++) this.seats.push([x - 1.5 + i * 1.5, tz + a, yaw]);
      }
      lamp.push([Y(0.11, 0.15, 0.3, 6), '#ffffff', x, 3.2, 0]); parts.push([Y(0.015, 0.015, 1.2, 5), '#3a2c18', x, 3.95, 0], [new THREE.ConeGeometry(0.17, 0.16, 6), '#b98d35', x, 3.43, 0], [Y(0.16, 0.11, 0.07, 6), '#b98d35', x, 3.02, 0]);
    }
    for (const x of [-9.95, -3.3, 3.3, 9.95]) for (const z of [-3.35, 3.35]) parts.push([Y(0.06, 0.06, 2.85, 8), '#e8e1d0', x, 1.42, z]);
    const g = this.tent = new THREE.Group(); g.position.set(o.x, G.world.heightAt(o.x, o.z), o.z); g.rotation.y = o.rot;
    const add = (list, opt) => { const m = new THREE.Mesh(model(list), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...opt })); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    this.lit = [add(parts, { roughness: 0.7, emissive: 0xff9a40, emissiveIntensity: 0 }), add(trim, { emissive: 0x8c1d2f, emissiveIntensity: 0 })]; this.cloth = add(cloth, { side: THREE.DoubleSide, emissive: 0xffc27a, emissiveIntensity: 0 }); this.lanterns = add(lamp, { color: 0xffd9a0, emissive: 0xffa63d, emissiveIntensity: 1 }); this.lanterns.castShadow = false;
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = '#8c1d2f'; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#f6e7c0'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'bold 62px "Segoe UI", Tahoma, sans-serif'; x.fillText('Iftar for everyone  ·  إفطار للجميع', 512, 68);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; const sg = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.7), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.8, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.12 })); sg.position.set(0, 3.15, 3.4); g.add(sg); this.sign = sg;
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(24, 11).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.tex ||= glowTex(), color: 0xffb765, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); pool.position.y = 0.09; g.add(pool); this.pool = pool;
    // walls for the player: only there while the tent is there
    const K = this.tentCol = new Colliders(40), C = K; for (const px of [-9.95, -3.3, 3.3, 9.95]) for (const pz of [-3.35, 3.35]) { const [a, b] = this.local(o, px, pz); C.circle(a, b, 0.1, 3); } for (const [px, pz] of this.tables) { const [a, b] = this.local(o, px - 2, pz), [c, d] = this.local(o, px + 2, pz); C.seg(a, b, c, d, 0.33, 0.45); }
    Object.assign(K, { x0: o.x - 14, x1: o.x + 14, z0: o.z - 14, z1: o.z + 14 }); G.scene.add(g);
  }
  makeGun() {
    const G = this.G, o = this.gunAt, w = '#5b3a1e', d = '#3b3f3a', parts = [[Y(0.15, 0.22, 2.1, 16), d, 0, 1.12, 0.35, 0, Math.PI / 2 - 0.42], [Y(0.18, 0.18, 0.08, 16), d, 0, 1.53, 1.27, 0, Math.PI / 2 - 0.42], [new THREE.SphereGeometry(0.22, 12, 8), d, 0, 0.68, -0.62], [B(0.34, 0.24, 2.2), w, 0, 0.5, -0.5, 0, -0.16], [B(1.3, 0.1, 0.1), w, 0, 0.6, 0.1]];
    for (const s of [-1, 1]) { parts.push([new THREE.TorusGeometry(0.56, 0.05, 6, 22), w, s * 0.62, 0.6, 0.1, Math.PI / 2], [Y(0.1, 0.1, 0.16, 10), '#8a7434', s * 0.62, 0.6, 0.1, 0, 0, Math.PI / 2]); for (let k = 0; k < 5; k++) parts.push([B(0.05, 1.08, 0.05), w, s * 0.62, 0.6, 0.1, 0, k * Math.PI / 5]); }
    const g = this.gun = new THREE.Group(); g.position.set(o.x, G.world.heightAt(o.x, o.z), o.z); g.rotation.y = o.rot; const m = new THREE.Mesh(model(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 })); m.castShadow = true; g.add(m); G.scene.add(g);
    const C = this.gunCol = new Colliders(40); C.circle(o.x, o.z, 0.9, 1.4); Object.assign(C, { x0: o.x - 2, x1: o.x + 2, z0: o.z - 2, z1: o.z + 2 });
    for (let k = 0; k < 12; k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex ||= glowTex(), transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; G.scene.add(s); this.puffs.push({ s, a: -1 }); }
  }
  makeFire() {
    const n = SHELLS * SPARKS, g = new THREE.BufferGeometry(), A = this.fa = { aP: new Float32Array(n * 3), aV: new Float32Array(n * 3), aC: new Float32Array(n * 3), aT: new Float32Array(n * 2).fill(-99) };
    for (const k in A) g.setAttribute(k, new THREE.BufferAttribute(A[k], k === 'aT' ? 2 : 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('position', g.attributes.aP); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uS: { value: 600 } },
      vertexShader: `attribute vec3 aP, aV, aC; attribute vec2 aT; uniform float uT, uS; varying vec3 vC;
        void main() { float t = uT - aT.x; vec3 p = aP; float a = 0.0, s = 1.0;
          if (t < 0.0 && t > -1.5 && aT.y < 0.07) { float u = (t + 1.5) / 1.5 - aT.y; p.y = mix(1.0, aP.y, 1.0 - (1.0 - u) * (1.0 - u)); a = 0.5 * step(0.0, u); s = 0.8; vC = vec3(1.0, 0.75, 0.4) * a; }
          else if (t >= 0.0 && t < 3.4) { float d = (1.0 - exp(-1.5 * t)) / 1.5; p += aV * d; p.y -= 5.5 * t * t; a = 1.0 - smoothstep(1.3, 3.2 - aT.y, t); a *= 0.75 + 0.25 * sin(uT * 34.0 + aT.y * 400.0); s = 1.25; vC = mix(vec3(1.6), aC * 1.9, smoothstep(0.0, 0.35, t)) * a; }
          else { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
          vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uS * s * 8.0 / -v.z, 2.2, 26.0); }`,
      fragmentShader: `varying vec3 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC * exp(-d * d * 4.5) * step(d, 1.0), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` });
    this.fw = new THREE.Points(g, m); this.fw.frustumCulled = false; this.fw.renderOrder = 5; this.G.scene.add(this.fw); this.shell = 0; this.slot = -1;
    const W = this.G.world; this.sky = []; // places on the water of Doha Bay, away from the land
    for (let k = 0; k < 400 && this.sky.length < 24; k++) { const r = mulberry32(k * 77 + 5), x = -900 + r() * 1500, z = -950 - r() * 1000; if ([[0, 0], [110, 0], [-110, 0], [0, 110], [0, -110]].every(([a, b]) => W.landAt(x + a, z + b) < 0.05)) this.sky.push([x, z]); }
  }

  // ---------- every day looks right ----------
  sync() {
    const G = this.G, C = G.cal, ram = C.ramadan, key = [ram, C.eid, C.national].join(); if (key === this.key) return; this.key = key;
    Props.fest = C.national ? 'flag' : ram || C.eid ? 'moon' : null;
    if (ram && !this.tent) { this.makeTent(); this.makeGun(); } if (this.tent) { this.tent.visible = this.gun.visible = ram; const S = G.world.col.sets; for (const c of [this.tentCol, this.gunCol]) { const i = S.indexOf(c); if (ram && i < 0) S.push(c); if (!ram && i >= 0) S.splice(i, 1); } if (!ram) this.home(); }
  }
  home() { for (const n of this.guests) this.G.npcs.remove(n); this.guests = []; }
  mealTime() { const t = this.G.state.time, f = PRAYERS[0].t; return !this.ramadan ? null : t >= PRAYERS[3].t && t < PRAYERS[4].t ? 'iftar' : t >= f - 90 && t < f ? 'suhoor' : t >= PRAYERS[3].t - 45 && t < PRAYERS[3].t ? 'soon' : null; }

  update(dt) {
    const G = this.G, S = G.state, P = G.player; if ((this.t -= dt) < 0) { this.t = 1; this.sync(); if (this.ramadan && this.tent) this.people(); }
    const out = G.mode !== 'inside', dk = G.env.dark ?? G.env.night;
    if (this.tent?.visible) { this.lanterns.material.emissiveIntensity = 0.3 + dk * 3.2; this.cloth.material.emissiveIntensity = dk * 0.3; this.lit[0].material.emissiveIntensity = dk * 0.05; this.lit[1].material.emissiveIntensity = dk * 0.5; this.sign.material.emissiveIntensity = 0.05 + dk * 0.5; this.pool.material.opacity = dk * 0.5; }
    for (const q of this.puffs) if (q.a >= 0) { q.a += dt; const u = q.a / q.l; if (u >= 1) { q.a = -1; q.s.visible = false; continue; } q.s.visible = out; q.s.position.addScaledVector(q.v, dt); q.v.multiplyScalar(1 - dt * 1.6); q.s.scale.setScalar(q.r * (0.5 + u * 2.2)); q.s.material.opacity = q.o * (1 - u); }
    const show = (G.cal.eid || G.cal.national) && S.time >= SHOW[0] && S.time < SHOW[1]; if (show && !this.fw) this.makeFire();
    if (this.fw) { const U = this.fw.material.uniforms; U.uT.value += dt; U.uS.value = G.renderer.domElement.height; this.fw.visible = out && (show || U.uT.value - this.lastFire < 4); if (show) this.launch(); }
  }
  // people come to the tent before the meal and go home afterwards
  people() {
    const G = this.G, o = this.tentAt, P = G.player.pos, near = G.mode !== 'inside' && Math.hypot(P.x - o.x, P.z - o.z) < 150, want = near && this.mealTime() ? (G.phone ? 6 : 11) : 0;
    if (!want) { if (this.guests.length) this.home(); return; }
    if (this.guests.length < want) { const i = this.guests.length, [x, z, yaw] = this.seats[(i * 7 + 2) % this.seats.length], [a, b] = this.local(o, x, z), n = G.deeds.spawnNPC(randomLook(Math.random, ['casual', 'thobe', 'casual'][i % 3]), a, b, o.rot + yaw); n.mode = 'cross'; this.guests.push(n); this.t = 0.12; }
  }

  // ---------- the cannon ----------
  cannon() {
    if (!this.gun || !this.ramadan) return; const G = this.G, o = this.gunAt, P = G.player.vehicle ? G.player.vehicle.pos : G.player.pos, d = Math.hypot(P.x - o.x, P.z - o.z); G.audio.boom(d); if (d > 500) return;
    const s = Math.sin(o.rot), c = Math.cos(o.rot), at = new THREE.Vector3(o.x + s * 1.35, this.gun.position.y + 1.6, o.z + c * 1.35);
    this.puffs.forEach((q, k) => { const f = k < 2; q.a = 0; q.l = f ? 0.22 : 2.2 + Math.random() * 1.6; q.r = f ? 2.4 - k : 0.7 + Math.random() * 0.6; q.o = f ? 1 : 0.8; q.s.material.color.set(f ? (k ? 0xfff2c8 : 0xff9a3a) : 0xcfcac2).multiplyScalar(f ? 4 : 1); q.s.material.blending = f ? THREE.AdditiveBlending : THREE.NormalBlending; q.s.position.copy(at); q.v = new THREE.Vector3(s * (2 + k * 0.5) + Math.random() - 0.5, 0.9 + Math.random() * 1.2, c * (2 + k * 0.5) + Math.random() - 0.5); });
  }

  // ---------- fireworks: the game time decides what is launched, so everybody sees the same ----------
  launch() {
    const G = this.G, sl = Math.floor(G.state.time / 0.85); if (sl === this.slot) return; this.slot = sl; const R = mulberry32(G.state.day * 7919 + sl), T = this.fw.material.uniforms.uT.value, A = this.fa, end = G.state.time > SHOW[1] - 12, nat = G.cal.national;
    for (let n = 0; n < (end ? 3 : R() < 0.35 ? 2 : 1); n++) {
      const k = this.shell++ % SHELLS, [x, z] = this.sky[Math.floor(R() * this.sky.length)] || [300, -1500], y = 230 + R() * 170, at = T + 1.5 + n * 0.25, kind = R(), pow = 120 + R() * 90, C = new THREE.Color(), C2 = new THREE.Color();
      if (nat) { C.set(0xff1f56); C2.set(0xffffff); } else { C.setHSL(R(), 0.95, 0.55); C2.setHSL(R(), 0.8, 0.65); }
      for (let i = 0; i < SPARKS; i++) {
        const j = k * SPARKS + i, a = i * 2.39996, h = 1 - 2 * (i + 0.5) / SPARKS, q = Math.sqrt(1 - h * h), in2 = kind > 0.6 && i % 3 === 0, v = pow * (in2 ? 0.5 : kind < 0.2 ? 0.35 + R() * 0.65 : 0.94 + R() * 0.12); const ring = kind > 0.2 && kind < 0.36;
        A.aP.set([x, y, z], j * 3); A.aV.set(ring ? [Math.cos(a) * v, Math.sin(a) * v * 0.35, Math.sin(a) * v] : [Math.cos(a) * q * v, h * v, Math.sin(a) * q * v], j * 3); const c = in2 || kind < 0.2 && i % 2 ? C2 : C; A.aC.set([c.r, c.g, c.b], j * 3); A.aT.set([at, i / SPARKS], j * 2);
      }
      const P = G.player.pos; this.lastFire = at; setTimeout(() => { if (G.running) G.audio.boom(Math.hypot(P.x - x, P.z - z, y) * 0.8); }, 1500 + n * 250);
    }
    for (const k in A) this.fw.geometry.attributes[k].needsUpdate = true;
  }

  // ---------- what the player can do at the tent ----------
  interactables() {
    if (!this.tent?.visible) return []; const G = this.G, S = G.state, o = this.tentAt, P = G.player.pos; if (Math.hypot(P.x - o.x, P.z - o.z) > 30) return []; const m = this.mealTime(), out = [], [hx, hz] = this.local(o, 0, 4.4);
    if (m === 'iftar' || m === 'suhoor') for (const [x, z, yaw] of this.seats) { const [a, b] = this.local(o, x, z); if (Math.hypot(a - P.x, b - P.z) < 1.6 && !this.guests.some(n => Math.hypot(n.pos.x - a, n.pos.z - b) < 0.5)) { out.push({ x: a, z: b, r: 1.6, label: m === 'iftar' ? 'Sit down and eat iftar with everyone' : 'Sit down and eat suhoor', action: () => this.eat(a, b, o.rot + yaw, m) }); break; } }
    if (S.tentDay !== S.day) out.push({ x: hx, z: hz, r: 2.4, hold: 3, label: 'Help to prepare the meals', onHold: () => { G.player.state = 'busy'; G.player.busyMode = 'help'; }, cancel: () => { if (G.player.state === 'busy') G.player.state = 'foot'; }, action: () => { if (G.player.state === 'busy') G.player.state = 'foot'; S.tentDay = S.day; G.eco.deed(25, 'Helped to prepare meals at the iftar tent', 'volunteering'); G.ui.toast('🍱 The meals are ready for sunset. Jazak Allahu khayran!', 4); } });
    return out;
  }
  eat(x, z, yaw, kind) {
    const G = this.G, P = G.player, S = G.state; if (P.state !== 'foot') return; P.pos.x = x; P.pos.z = z; P.yaw = P.char.root.rotation.y = yaw; P.vel.set(0, 0, 0); P.state = 'busy'; P.busyMode = 'cross'; G.ui.toast(kind === 'iftar' ? '🌴 Bismillah. First dates and water, then machboos.' : '🍲 Bismillah. A good suhoor gives strength for the day.', 4);
    setTimeout(() => { if (P.state !== 'busy') return; P.state = 'foot'; S.health = Math.min(100, S.health + 40); S.stamina = 100; G.eco.ramadanMeal(kind === 'iftar' ? 'everybody at the iftar tent' : '', 15); G.ui.toast(`Alhamdulillah! You feel strong again.${kind === 'suhoor' ? ` Fajr is at ${fmtTime(PRAYERS[0].t)}.` : ''}`, 4); }, 6000);
  }
}
