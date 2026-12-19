// HUD, minimap, full map, menus (phone), toasts, banners, speech bubbles, character customisation, settings
import { makeCode } from './account.js';
import { tr, langButtons } from './i18n.js';
import * as THREE from 'three';
import { PRAYERS, SUN } from './config.js';
import { openStudio } from './studio.js';
import { fmtQAR, fmtTime, clamp, mapFetch } from './util.js';
import { FOOD, GOODS, GROCERY, OUTFITS, Economy } from './economy.js';
import { CATALOG, catalog } from './vehicles.js';
import { SKIN } from './character.js';
import { esc } from './net.js';
import { WEATHERS } from './sky.js';
import { touchText, keyIcon, TOUCH_HELP } from './touch.js';
import { padText } from './pad.js';
import { paintAirports } from './airmap.js';

const $ = id => document.getElementById(id);
export const ICON = { school: '🏫', mosque: '🕌', restaurant: '🍽', cafe: '☕', bank: '🏦', grocery: '🛒', clothing: '👔', jobs: '💼', realty: '🏘', property: '🏠', charity: '💚', hotel: '🏨', office: '🏢', mall: '🛍', dealer: '🚗', hospital: '🏥', petrol: '⛽', trader: '🧺', taxi: '🚕', workshop: '🔧', fuel: '⛽' };
// The school stands out on every map: a blue pin with 🏫 whose tip is the school door, and its name under it
export function schoolPin(c, x, y, name, k = 1) {
  c.save(); c.translate(x, y); c.scale(k, k); c.fillStyle = '#1d5fbf'; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, 0); c.lineTo(-7, -14); c.arc(0, -21, 12, Math.PI * 0.8, Math.PI * 2.2); c.closePath(); c.fill(); c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '14px Segoe UI Emoji'; c.fillText('🏫', 0, -21);
  if (name) { c.font = 'bold 12px Segoe UI'; c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,0.9)'; c.strokeText(name, 0, 9); c.fillStyle = '#123d7a'; c.fillText(name, 0, 9); } c.restore();
}

export class UI {
  constructor(G) {
    this.G = G; this.modalOpen = false; this.bubbles = []; this.waypoint = null; this.toastQ = [];
    this.mini = $('minimap'); this.mctx = this.mini.getContext('2d');
    this.tab = 'status';
    this._v = new THREE.Vector3();
  }

  get touch() { return this.G.input.touch.on; }
  tt(s) { const P = this.G.pad; return P?.on ? padText(s, P) : this.touch ? touchText(s) : s; }
  padHelp() { const P = this.G.pad; return P && (P.connected || P.on) ? P.help() : ''; }
  onResize() { if (this.modalOpen === 'map') { const cv = $('mapCanvas'); cv.width = innerWidth; cv.height = innerHeight; this.drawFullMap(); } }

  // ---------- map rendering ----------
  buildMapImage() { // land/sea picture (10 m per pixel) + real roads as vectors, grouped by importance
    const W = this.G.world, D = W.D, c = this.mapImg = document.createElement('canvas'); c.width = D.nx; c.height = D.nz; const x = c.getContext('2d'), im = x.createImageData(D.nx, D.nz); for (let k = 0; k < D.nx * D.nz; k++) { const l = W.bits[k >> 3] >> (k & 7) & 1, o = k * 4; im.data[o] = l ? 232 : 124; im.data[o + 1] = l ? 222 : 178; im.data[o + 2] = l ? 203 : 198; im.data[o + 3] = 255; } x.putImageData(im, 0, 0);
    this.roads = []; mapFetch('over.json').then(r => r.json()).then(a => { this.roads = a.map(q => { const p = q.slice(2); let a0 = 1e9, b0 = 1e9, a1 = -1e9, b1 = -1e9; for (let k = 0; k < p.length; k += 2) { a0 = Math.min(a0, p[k]); a1 = Math.max(a1, p[k]); b0 = Math.min(b0, p[k + 1]); b1 = Math.max(b1, p[k + 1]); } return { c: q[0], w: q[1], p, a0, b0, a1, b1 }; }).sort((a, b) => b.c - a.c); if (this.modalOpen === 'map') this.drawFullMap(); });
  }
  paintCity(c, w, h, cx, cz, z) {
    const D = this.G.world.D, X = v => w / 2 + (v - cx) * z, Z = v => h / 2 + (v - cz) * z; c.fillStyle = '#7cb2c6'; c.fillRect(0, 0, w, h); c.imageSmoothingEnabled = z > 0.12; c.drawImage(this.mapImg, X(D.x0), Z(D.z0), D.nx * 10 * z, D.nz * 10 * z); paintAirports(c, X, Z, z, w, h);
    if (z > 0.35) { c.save(); c.translate(w / 2, h / 2); c.scale(z, z); this.paintTiles(c, { x: cx, z: cz }, Math.hypot(w, h) / 2 / z, true); c.restore(); }
    const a0 = cx - w / 2 / z, a1 = cx + w / 2 / z, b0 = cz - h / 2 / z, b1 = cz + h / 2 / z, max = z < 0.03 ? 2 : z < 0.06 ? 3 : z < 0.12 ? 4 : 5, col = ['#e0894a', '#eda75c', '#f2c66d', '#f7e3a1', '#ffffff', '#ffffff']; c.lineCap = c.lineJoin = 'round';
    for (const pass of [0, 1]) for (let k = max; k >= 0; k--) { c.beginPath(); for (const r of this.roads) if (r.c === k && r.a1 > a0 && r.a0 < a1 && r.b1 > b0 && r.b0 < b1) { c.moveTo(X(r.p[0]), Z(r.p[1])); for (let i = 2; i < r.p.length; i += 2) c.lineTo(X(r.p[i]), Z(r.p[i + 1])); } const lw = Math.max([2.6, 2.2, 1.8, 1.3, 1, 0.7][k], [18, 14, 12, 9, 8, 7][k] * z); c.lineWidth = pass ? lw : lw + 1.4; c.strokeStyle = pass ? col[k] : 'rgba(120,100,80,0.5)'; if (pass || z > 0.05) c.stroke(); }
    c.textAlign = 'center'; c.textBaseline = 'middle'; for (const [n, x, zz, k] of D.labels) { if (k === 2 && z < 0.1 || k === 1 && z < 0.035) continue; c.font = `${k ? 600 : 'bold'} ${k === 0 ? 17 : k === 1 ? 13 : 11}px Segoe UI`; c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,0.8)'; const s = tr(n); c.strokeText(s, X(x), Z(zz)); c.fillStyle = '#3a4350'; c.fillText(s, X(x), Z(zz)); }
    c.font = '11px Segoe UI'; c.textAlign = 'right'; c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillRect(w - 252, h - 20, 252, 20); c.fillStyle = '#333'; c.fillText('Map data © OpenStreetMap contributors (ODbL)', w - 6, h - 9); c.textAlign = 'center';
  }
  paintTiles(c, pos, R) { for (const t of this.G.world.tiles.values()) if (t.mini && Math.abs(t.cx - pos.x) < R + 200 && Math.abs(t.cz - pos.z) < R + 200) c.drawImage(t.mini, t.cx - pos.x - 200, t.cz - pos.z - 200, 400.6, 400.6); }

  // ---------- HUD ----------
  initHUD() {
    this.buildMapImage();
    $('hud').classList.remove('hidden');
    $('mapCanvas').addEventListener('click', e => this.onMapClick(e));
    $('mapCanvas').addEventListener('wheel', e => { this.mapZoom = clamp((this.mapZoom || 0.12) * (e.deltaY > 0 ? 0.82 : 1.22), 0.018, 2.2); this.drawFullMap(); e.preventDefault(); }, { passive: false });
    let drag = null; const cvM = $('mapCanvas'), pts = new Map(); let gap = 0; const zoomBy = k => { this.mapZoom = clamp(this.mapZoom * k, 0.018, 2.2); this.drawFullMap(); }, spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    $('mapIn').onclick = () => zoomBy(1.4); $('mapOut').onclick = () => zoomBy(1 / 1.4); $('mapClose').onclick = () => this.closeAll();
    cvM.addEventListener('pointerdown', e => { if (e.isPrimary) pts.clear(); this._dragMoved = false; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size > 1) { gap = spread(); drag = null; this._pinch = true; return; } this._pinch = false; drag = { x: e.clientX, y: e.clientY, cx: this.mapCX, cz: this.mapCZ, moved: false }; });
    addEventListener('pointermove', e => { if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2 && gap) { const g = spread(); zoomBy(g / gap); gap = g; return; } if (!drag) return; const z = this.mapZoom; this.mapCX = drag.cx - (e.clientX - drag.x) / z; this.mapCZ = drag.cz - (e.clientY - drag.y) / z; if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > (e.pointerType === 'touch' ? 9 : 4)) drag.moved = true; this.drawFullMap(); });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { pts.delete(e.pointerId); if (drag) this._dragMoved = drag.moved; else if (this._pinch) this._dragMoved = true; drag = null; });
    $('modal').addEventListener('mousedown', e => e.stopPropagation());
  }

  update(dt) {
    const G = this.G, S = G.state, P = G.player;
    $('money').textContent = fmtQAR(S.money);
    $('bankline').textContent = 'Bank ' + fmtQAR(S.bank);
    $('hasanat').textContent = S.hasanat.toLocaleString('en-US');
    $('hpbar').style.width = S.health + '%'; $('stbar').style.width = S.stamina + '%';
    $('clock').textContent = fmtTime(S.time) + (G.cal.ramadan ? ' 🌙' : '');
    $('dayline').textContent = 'Day ' + S.day;
    const w = WEATHERS[G.sky.weather] || WEATHERS.clear;
    $('weather').textContent = `${w.icon} ${w.label} · ${Math.round(26 + 8 * G.env.day - G.env.rain * 6 - (G.env.cloud || 0) * 2 - G.env.sand * 2 - G.env.night * 4)}°C`;
    const pos = P.vehicle ? P.vehicle.pos : P.pos;
    this.areaT = (this.areaT || 0) - dt; if (this.areaT <= 0) { this.areaT = 0.6; $('area').textContent = G.mode === 'inside' ? (G.interiors.poi?.name || 'Inside') : G.world.areaName(pos.x, pos.z); }
    const pr = G.prayer.hud(); $('prayer').textContent = pr.text; $('prayer').classList.toggle('now', !!(pr.cur && !G.prayer.prayedToday(pr.cur.name)));
    if (G.cal.ramadan) { $('fast').classList.remove('hidden'); $('fast').textContent = S.fasting ? `🌙 Fasting · Iftar at ${fmtTime(PRAYERS[3].t)}` : `🌙 ${G.cal.real ? G.cal.ramDay + ' Ramadan' : 'Ramadan Kareem'}`; } else $('fast').classList.add('hidden');
    // speedometer
    if (P.vehicle && P.state === 'drive') {
      $('speedo').classList.remove('hidden');
      $('kmh').textContent = Math.round(Math.abs(P.vehicle.speed) * 3.6);
      $('carname').textContent = `${P.vehicle.model.brand} ${P.vehicle.model.name}`;
      $('dmgbar').style.width = (100 - P.vehicle.damage) + '%';
    } else $('speedo').classList.add('hidden');
    // mission
    const mh = G.quests.hud() || G.missions.hud();
    if (mh) { $('mission').classList.remove('hidden'); $('mtitle').textContent = mh.title; $('mtext').textContent = this.tt(mh.text); $('mtimer').textContent = mh.timer !== undefined && mh.timer !== null ? (mh.timer < 0 ? '0' : Math.ceil(mh.timer)) + 's' : ''; }
    else $('mission').classList.add('hidden');
    this.miniT = (this.miniT || 0) - dt; if (this.miniT <= 0) { this.miniT = 0.04; this.drawMinimap(); }
    this.updateBubbles(dt);
    if (this.toastQ.length && !this.toastShowing) this.nextToast();
  }

  drawMinimap() {
    const G = this.G, c = this.mctx, Wd = this.mini.width, Hd = this.mini.height;
    const P = G.player, pos = G.mode === 'inside' ? G.interiors.outside : (P.vehicle ? P.vehicle.pos : P.pos);
    if (!pos) return;
    const zoom = this.mzoom = (this.mzoom || 0.75) + ((P.vehicle ? (Math.abs(P.vehicle.speed) > 18 ? 0.36 : 0.52) : 0.78) - (this.mzoom || 0.75)) * 0.06;
    const rot = G.cam.yaw;
    c.save(); c.clearRect(0, 0, Wd, Hd);
    c.beginPath(); c.arc(Wd / 2, Hd / 2, Wd / 2 - 2, 0, Math.PI * 2); c.clip();
    c.fillStyle = '#1c5a6e'; c.fillRect(0, 0, Wd, Hd);
    c.translate(Wd / 2, Hd / 2); c.rotate(rot - Math.PI); c.scale(zoom, zoom);
    c.fillStyle = '#e4d9c3'; if (G.world.landAt(pos.x, pos.z) > 0.2 || G.world.roadAt(pos.x, pos.z, 4)) { } this.paintTiles(c, pos, 330);
    const toM = (x, z) => [x - pos.x, z - pos.z];
    G.nav.paint(c, x => x - pos.x, z => z - pos.z, 5.5 / zoom, 420);
    // POIs
    c.font = '12px Segoe UI Emoji'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const p of G.world.pois) {
      const [mx, mz] = toM(p.x, p.z); if (Math.abs(mx) > 300 || Math.abs(mz) > 300) continue;
      if (p.type === 'property' && !G.state.properties.includes(p.id) && Math.hypot(mx, mz) > 100) continue;
      c.save(); c.translate(mx, mz); c.rotate(-(rot - Math.PI)); c.scale(1 / zoom, 1 / zoom); if (p.type === 'school') schoolPin(c, 0, 0, '', 0.8); else c.fillText(ICON[p.type] || '•', 0, 0); c.restore();
    }
    const dot = (x, z, color, r = 4, glyph) => { const [mx, mz] = toM(x, z); let dx = mx, dz = mz; const L = Math.hypot(dx, dz), lim = (Wd / 2 - 8) / zoom; if (L > lim) { dx *= lim / L; dz *= lim / L; } c.save(); c.translate(dx, dz); c.rotate(-(rot - Math.PI)); c.scale(1 / zoom, 1 / zoom); if (glyph) { c.fillStyle = color; c.font = '14px Segoe UI Emoji'; c.fillText(glyph, 0, 0); } else { c.fillStyle = color; c.strokeStyle = '#000'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.stroke(); } c.restore(); };
    for (const m of G.deeds.markers()) dot(m.x, m.z, '#3ddc84', 5, m.heart ? '💚' : null); for (const e of G.social.markers()) dot(e.x, e.z, '#ff8ac0', 6);
    for (const m of G.missions.markers()) dot(m.x, m.z, '#ffd34d', 6);
    if (this.waypoint) dot(this.waypoint.x, this.waypoint.z, '#4da3ff', 6);
    for (const m of G.quests.markers()) dot(m.x, m.z, '#ffd34d', 6);
    if (G.net) for (const r of G.net.players.values()) if (r.buf.length && !r.inside) dot(r.pos.x, r.pos.z, G.net.isFriend(r.id) ? '#7dffb0' : '#5cc8ff', 5);
    // owned car
    const car = G.vehicles.list.find(v => v.recId === G.state.activeCar);
    if (car && car !== P.vehicle) dot(car.pos.x, car.pos.z, '#ff6b6b', 4);
    // traffic dots nearby
    c.restore();
    // player arrow
    c.save(); c.translate(Wd / 2, Hd / 2); c.rotate(-(P.yaw - rot) + 0);
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.closePath(); c.fill(); c.stroke();
    c.restore();
    // north indicator
    const na = rot - Math.PI;
    c.fillStyle = '#fff'; c.font = 'bold 12px Segoe UI'; c.textAlign = 'center';
    c.fillText('N', Wd / 2 + Math.sin(-na) * (Wd / 2 - 12) * -1, Hd / 2 - Math.cos(-na) * (Hd / 2 - 12) * 1);
  }

  // ---------- full map ----------
  openMap() {
    if (this.modalOpen) return;
    const G = this.G; this.modalOpen = 'map'; G.input.unlock();
    $('mapScreen').classList.remove('hidden'); this.taxiButton();
    const P = G.player.vehicle ? G.player.vehicle.pos : (G.mode === 'inside' ? G.interiors.outside : G.player.pos);
    this.mapCX = P.x; this.mapCZ = P.z; this.mapZoom = this.mapZoom || 0.16;
    const cv = $('mapCanvas'); cv.width = innerWidth; cv.height = innerHeight;
    this.drawFullMap();
  }
  drawFullMap() {
    const G = this.G, cv = $('mapCanvas'), c = cv.getContext('2d');
    const z = this.mapZoom; this.paintCity(c, cv.width, cv.height, this.mapCX, this.mapCZ, z);
    const toS = (x, zz) => [cv.width / 2 + (x - this.mapCX) * z, cv.height / 2 + (zz - this.mapCZ) * z];
    G.nav.paint(c, x => toS(x, 0)[0], zz => toS(0, zz)[1], 5); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${z > 0.3 ? 18 : 14}px Segoe UI Emoji`;
    for (const p of G.world.pois) { if (p.type === 'school' || z < 0.07 && p.type !== 'hospital' && p.type !== 'dealer' || (p.type === 'mosque' && z < 0.14)) continue; const [sx, sy] = toS(p.x, p.z); c.fillText(ICON[p.type] || '•', sx, sy); }
    for (const l of G.world.landmarks) { const [sx, sy] = toS(l.x, l.z); c.fillText(G.state.photos.includes(l.id) ? '✅' : '📷', sx, sy - 14); if (z > 0.05) { c.save(); c.font = 'bold 12px Segoe UI'; c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,0.85)'; c.strokeText(tr(l.name), sx, sy + 4); c.fillStyle = '#5a1030'; c.fillText(tr(l.name), sx, sy + 4); c.restore(); } }
    for (const p of G.world.pois) if (p.type === 'school') { const [sx, sy] = toS(p.x, p.z); schoolPin(c, sx, sy, z > 0.03 ? tr(p.name) : '', z > 0.3 ? 1.2 : 1); }
    const P = G.player.vehicle ? G.player.vehicle.pos : (G.mode === 'inside' ? G.interiors.outside : G.player.pos);
    const [px, py] = toS(P.x, P.z);
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.arc(px, py, 8, 0, Math.PI * 2); c.fill(); c.stroke();
    if (this.waypoint) { const [wx, wy] = toS(this.waypoint.x, this.waypoint.z); c.fillStyle = '#4da3ff'; c.beginPath(); c.arc(wx, wy, 9, 0, Math.PI * 2); c.fill(); c.stroke(); }
    // mission pins (available missions with a fixed location)
    c.font = 'bold 10px Segoe UI'; c.lineWidth = 1.5;
    for (const q of G.quests.list) { if (!q.loc || (!q.loc[1] && !q.loc[2]) || q.passive) continue; const s = G.quests.status(q); if (s === 'done' || s === 'locked') continue; const [qx, qy] = toS(q.loc[1], q.loc[2]); c.fillStyle = q.mp ? '#5cc8ff' : '#ffd34d'; c.strokeStyle = '#000'; c.beginPath(); c.arc(qx + 12, qy + 10, 7, 0, Math.PI * 2); c.fill(); c.stroke(); c.fillStyle = '#000'; c.fillText(q.id, qx + 12, qy + 10); }
    c.font = ` ${Math.round(12 + this.mapZoom * 3)}px Segoe UI Emoji`;
    for (const m of [...G.missions.markers(), ...G.quests.markers()]) { const [mx, my] = toS(m.x, m.z); c.fillStyle = '#ffd34d'; c.strokeStyle = '#000'; c.beginPath(); c.arc(mx, my, 10, 0, Math.PI * 2); c.fill(); c.stroke(); }
    if (G.net) for (const r of G.net.players.values()) { if (!r.buf.length || r.inside) continue; const [rx, ry] = toS(r.pos.x, r.pos.z); c.fillStyle = G.net.isFriend(r.id) ? '#7dffb0' : '#5cc8ff'; c.strokeStyle = '#000'; c.beginPath(); c.arc(rx, ry, 7, 0, Math.PI * 2); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.font = 'bold 13px Segoe UI'; c.fillText(r.name, rx, ry - 14); }
    for (const m of G.deeds.markers()) { const [mx, my] = toS(m.x, m.z); c.fillText('💚', mx, my); }
    this.mapToWorld = (sx, sy) => ({ x: this.mapCX + (sx - cv.width / 2) / z, z: this.mapCZ + (sy - cv.height / 2) / z });
    if (G.pad?.on) { const cx = cv.width / 2, cy = cv.height / 2; for (const [w, col] of [[5, '#000'], [2.5, '#fff']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(cx, cy, 11, 0, Math.PI * 2); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(cx + a * 15, cy + b * 15); c.lineTo(cx + a * 26, cy + b * 26); } c.stroke(); } } // the controller sets the GPS at the cross
  }
  onMapClick(e) {
    if (this._dragMoved) { this._dragMoved = false; return; }
    const p = this.mapToWorld(e.clientX, e.clientY);
    if (this.waypoint && Math.hypot(this.waypoint.x - p.x, this.waypoint.z - p.z) < 14 / this.mapZoom) this.waypoint = null;
    else { const q = this.G.world.pois.map(o => [Math.hypot(o.x - p.x, o.z - p.z), o]).sort((a, b) => a[0] - b[0])[0], hit = q && this.mapZoom > 0.1 && q[0] < 12 / this.mapZoom && q[1]; this.setWaypoint(hit ? hit.x : p.x, hit ? hit.z : p.z, hit ? hit.name : ''); }
    this.drawFullMap();
  }
  setWaypoint(x, z, name) { this.waypoint = { x, z, name: name || '' }; this.taxiButton(); if (this.modalOpen !== 'map') this.toast(`🧭 The GPS shows you the way${name ? ' to ' + name : ''}.`, 2.5); }
  fare() { const w = this.waypoint, P = this.G.nav.here, d = Math.hypot(w.x - P.x, w.z - P.z); return [d, Math.round(10 + d / 1000 * 2.2)]; }
  taxiButton() { // fast travel by taxi to the waypoint: the real city is big
    const b = $('mapTaxi'); if (!b) return; if (!this.waypoint) { b.classList.add('hidden'); return; } const [d, fare] = this.fare(); b.classList.remove('hidden'); b.textContent = `🚕 Taxi to waypoint · ${(d / 1000).toFixed(1)} km · ${fmtQAR(fare)}`; b.onclick = () => this.ride();
  }
  taxi() { if (!this.waypoint) return; const [d, fare] = this.fare(), n = this.waypoint.name; this.confirm('🚕 Rawa Taxi', `${n ? esc(n) + ' · ' : ''}${(d / 1000).toFixed(1)} km · ${fmtQAR(fare)}`, () => { this.closeAll(); this.ride(); }); }
  ride() {
    const G = this.G, w = this.waypoint; if (!w) return; if (G.mode === 'inside') { this.toast('Step outside first.'); return; } if (G.player.vehicle || G.player.state !== 'foot') { this.toast('Get out of your vehicle first.'); return; } if (G.quests.active && G.quests.active.steps[G.quests.active.i]?.noTaxi) { this.toast('You cannot take a taxi during this mission step.'); return; } if (!G.eco.spend(this.fare()[1], 'Taxi ride')) return; this.closeAll(); G.cell.close(); G.travel(w.x, w.z); this.waypoint = null;
  }

  // ---------- generic menus ----------
  showModal(html, cls = '') {
    const G = this.G;
    this.modalOpen = this.modalOpen || 'menu';
    G.input.unlock();
    const m = $('modal'); m.className = 'modal ' + cls; m.innerHTML = this.tt(html); m.classList.remove('hidden');
    m.querySelectorAll('[data-close]').forEach(b => b.onclick = () => this.closeAll());
    return m;
  }
  closeAll() {
    const open = this.modalOpen; $('modal').classList.add('hidden'); $('mapScreen').classList.add('hidden');
    this.modalOpen = false; if (!open) this.G.cell?.close(); // a menu opened from the phone leads back to the phone
    if (this.G.running) this.G.input.lock();
  }
  menu({ title, subtitle, items, swatches }) {
    this.modalOpen = 'menu';
    const html = `<div class="panel"><div class="ph"><h2>${title}</h2><button class="x" data-close>✕</button></div>${subtitle ? `<p class="sub">${subtitle}</p>` : ''}
      <div class="list ${swatches ? 'swatches' : ''}">${items.map((it, i) => `<button class="item ${it.disabled ? 'dis' : ''}" data-i="${i}" ${it.swatch ? `style="background:${it.swatch}"` : ''}>${it.swatch ? '' : `<span>${it.label}</span>${it.sub ? `<small>${it.sub}</small>` : ''}`}</button>`).join('')}</div>
      <p class="hint">Esc to close</p></div>`;
    const m = this.showModal(html);
    m.querySelectorAll('.item').forEach(b => b.onclick = () => { const it = items[+b.dataset.i]; if (it.disabled) return; this.G.audio.click(); it.action && it.action(); });
  }
  confirm(title, text, yes) {
    this.menu({ title, subtitle: text, items: [{ label: '✅ Confirm', action: () => { yes(); } }, { label: 'Cancel', action: () => this.closeAll() }] });
  }

  // ---------- phone / main menu ----------
  openPhone(tab) { const C = this.G.cell; if (tab && C.on && C.app === tab && !this.modalOpen && this.byKey) { C.close(); return; } if (tab) C.open(tab, ''); else C.toggle(); } // the pages below are apps of the smartphone (cell.js)
  renderTab(tab) {
    const G = this.G, S = G.state, W = G.world;
    switch (tab) {
      case 'status': {
        const r = (k, v) => `<div class="row"><span>${k}</span><b>${v}</b></div>`;
        return `<div class="grid2"><div class="card"><h3>❤ Health</h3>${r('Health', Math.round(S.health) + '%')}${r('Stamina', Math.round(S.stamina) + '%')}${G.cal.ramadan ? r('Fasting', S.fasting ? 'Yes' : 'No') : ''}<h3>📈 Your life in Doha</h3>${r('Days', S.day)}${r('Cash and bank', fmtQAR(S.money + S.bank))}${r('Homes · cars · businesses', `${S.properties.length} · ${S.vehicles.length} · ${S.businesses.length}`)}${r('Missions completed', G.quests.totalDone())}${r('Deliveries · taxi fares', `${S.stats.deliveries} · ${S.stats.fares}`)}${r('Driven with your cars', S.vehicles.reduce((s, v) => s + (v.odo || 0), 0).toFixed(1) + ' km')}${r('Photos of sights', `${S.photos.length} / ${W.landmarks.length}`)}</div>
          <div class="btns"><button class="btn" data-act="save">💾 Save game</button><button class="btn ghost" data-go="bank">🏦 Bank</button><button class="btn ghost" data-go="prayer">🕌 Prayer times</button></div></div>`;
      }
      case 'missions': {
        const Q = G.quests, f = this.qFilter || 'all', fc = this.qCat || 'all';
        const act = Q.active, legacy = G.missions.active;
        const done = Q.totalDone();
        const pass = m => { const s = Q.status(m); if (fc !== 'all' && m.cat !== fc) return false; if (f === 'all') return true; if (f === 'mp') return !!(m.mp || m.cat === 'mp'); if (f === 'available') return s === 'available' || s === 'repeat'; if (f === 'done') return Q.isDone(m.id); return s === f; };
        const card = m => {
          const s = Q.status(m), pct = Math.round(Q.progress(m) * 100), has = m.loc && (m.loc[1] || m.loc[2]);
          const btn = s === 'active' ? '<button class="btn danger sm" data-qabort>Abandon</button>' : s === 'locked' ? `<i class="lk">🔒 ${Q.lockReason(m)}</i>` : s === 'done' ? '<span class="ok">✅ Done</span>' : m.passive ? '<i class="lk">Completes automatically</i>' : `<button class="btn sm" data-qstart="${m.id}">${s === 'repeat' ? 'Repeat' : 'Start'}</button>`;
          return `<div class="qcard st-${s}"><div class="qnum">${m.id}</div><div class="qbody"><b>${m.title}${m.mp || m.cat === 'mp' ? ' <span class="mpb">👥 Multiplayer</span>' : ''}${m.repeat ? ' <span class="pb">repeatable</span>' : ''}</b><small>${m.desc}</small>
            <small class="loc">📍 ${m.loc ? m.loc[0] : 'Doha'}${Q.doneCount(m.id) > 1 ? ` · done ${Q.doneCount(m.id)}×` : ''}</small><small class="rw">${m.money ? '💰 ' + fmtQAR(m.money) : ''}${m.money && m.hasanat ? ' · ' : ''}${m.hasanat ? '💚 ' + m.hasanat + ' Hasanat' : ''}</small>
            <div class="qbar"><i style="width:${pct}%"></i></div></div><div class="qact">${btn}${has ? `<button class="btn sm ghost" data-wp="${m.loc[1]},${m.loc[2]}">📍 Locate</button>` : ''}<small>${pct}%</small></div></div>`;
        };
        const chips = [['all', 'All'], ['available', 'Available'], ['active', 'Active'], ['done', 'Completed'], ['locked', 'Locked'], ['mp', '👥 Multiplayer']];
        return `<div class="qhead"><div><b>${done}</b>/${Q.list.length} missions completed<div class="qbar big"><i style="width:${done / Q.list.length * 100}%"></i></div></div><button class="btn sm" data-go="goals">🏅 Daily and weekly challenges${G.goals.ready ? ` (${G.goals.ready} to collect)` : ''}</button>
            <div class="chips">${chips.map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-qf="${k}">${l}</button>`).join('')}</div>
            <select data-qcat><option value="all">All categories</option>${Object.entries(Q.cats).map(([k, l]) => `<option value="${k}" ${fc === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          ${act ? `<div class="card active"><h3>▶ #${act.m.id} ${act.m.title}</h3><p>${Q.hud()?.text || ''}</p><button class="btn danger" data-qabort>Abandon mission</button></div>` : ''}
          ${legacy && !act ? `<div class="card active"><h3>▶ ${legacy.title}</h3><p>${legacy.text || ''}</p><button class="btn" data-act="abort">Stop activity</button></div>` : ''}
          ${Object.entries(Q.cats).map(([k, l]) => { const ms = Q.list.filter(m => m.cat === k && pass(m)); return ms.length ? `<h3>${l} <small>(${Q.list.filter(m => m.cat === k && Q.isDone(m.id)).length}/${Q.list.filter(m => m.cat === k).length})</small></h3>${ms.map(card).join('')}` : ''; }).join('') || '<p class="sub">No missions match this filter.</p>'}
          <h3>Free-play activities</h3><div class="btns">${[['delivery', '🛵 Food delivery'], ['dunes', '🏜 Dune challenge'], ['race', '🏁 Raceway GP'], ['cleanup', '🧹 Clean Doha'], ['foodbaskets', '🧺 Food baskets'], ...(G.cal.ramadan ? [['iftar', '🌙 Share iftar']] : [])].map(([id, l]) => `<button class="btn sm" data-start="${id}">${l}</button>`).join('')}</div>
          <h3>Hidden gems</h3><div class="chips">${W.hidden.map((h, i) => `<span class="chip ${S.hidden.includes(i) ? 'on' : ''}">${S.hidden.includes(i) ? '💎 ' + h.name : '❔ ???'}</span>`).join('')}</div>`;
      }
      case 'online': {
        const net = G.net;
        if (!net || !net.online) return `<div class="card"><h3>🌐 Playing offline</h3><p class="sub">This game is saved on this device only and is separate from your online account. It also works without internet. To play with friends in the same Doha, return to the title screen (reload the page) and choose <b>Play Online</b>, then create an account.</p></div>`;
        const r = net.room || {}, link = net.inviteLink(), esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
        const players = [...net.players.values()];
        return `<div class="grid2"><div class="card"><h3>🌐 Your session</h3>
            <div class="row"><span>${esc(r.name || '')}</span><b>${r.priv ? '🔒 Private' : '🌍 Public'} · code ${esc(r.code || '')}</b></div>
            <div class="row"><span>Players here</span><b>${players.length + 1} / 20</b></div>
            <p class="sub">Invite friends with this link — they open it, log in and appear next to you in Doha:</p>
            <div class="copyrow"><input readonly value="${esc(link)}" data-link><button class="btn sm" data-copy>Copy link</button></div>
            <div class="btns"><button class="btn sm" data-mkroom>🔒 New private session</button><button class="btn sm" data-pubroom>🌍 Join a public session</button></div>
            <div class="copyrow"><input placeholder="Session code" maxlength="8" data-code><button class="btn sm" data-joincode>Join</button></div>
            <h3>👥 Players in this session</h3>${players.length ? players.map(p => `<div class="row"><span>${net.isFriend(p.id) ? '★ ' : ''}${esc(p.name)}${p.inside ? ' <small>(inside a building)</small>' : p.vehicle ? ' <small>(driving)</small>' : ''}</span><span>${p.inside ? '' : `<button class="btn sm ghost" data-wp="${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)}">📍</button>`}${net.isFriend(p.id) ? '' : `<button class="btn sm" data-addf="${esc(p.name)}">Add friend</button>`}</span></div>`).join('') : '<i>Nobody else yet — share your invite link!</i>'}
            <h3>🌍 Public sessions</h3><div class="btns"><button class="btn sm ghost" data-rooms>Refresh list</button></div>${(net.roomList || []).map(x => `<div class="row"><span>${esc(x.name)} <small>${x.n} online</small></span>${x.code === r.code ? '<b>here</b>' : `<button class="btn sm" data-join="${esc(x.code)}">Join</button>`}</div>`).join('')}</div>
          <div class="card"><div class="btns"><button class="btn sm" data-go="friends">👥 My friends</button></div>
            <h3>💬 Chat</h3><p class="sub">Press <kbd>T</kbd> or <kbd>Enter</kbd> to chat with everyone in your session. To write to one friend, use the Messages app. Be kind — messages are filtered.</p>
            <div class="btns"><button class="btn sm danger" data-act="logout">Log out (${esc(net.me?.name || '')})</button></div></div></div>`;
      }
      case 'deeds': {
        const opp = G.deeds.list;
        return `<div class="hasanat-hero"><div class="big">${S.hasanat.toLocaleString()}</div><div>Hasanat earned in Doha Life</div><small>A fictional gameplay counter that celebrates good deeds. It is not a measure of real spiritual reward — only Allah knows and rewards our deeds.</small></div>
          <div class="grid2"><div class="card"><h3>💚 Opportunities nearby</h3>${opp.length ? opp.map(d => `<div class="row"><span>${d.title}</span><b>${Math.round(Math.hypot(d.x - G.player.pos.x, d.z - G.player.pos.z))} m</b></div><small>${d.desc}</small>`).join('') : '<i>None right now — explore the city, they appear often.</i>'}
          <h3>🤝 Community missions</h3><div class="btns"><button class="btn" data-start="cleanup">Clean Doha</button><button class="btn" data-start="foodbaskets">Food baskets</button>${G.cal.ramadan ? '<button class="btn" data-start="iftar">Share iftar</button>' : ''}</div><h3>🤲 Give and take part</h3><div class="btns"><button class="btn" data-go="camp">Charity campaign</button><button class="btn" data-go="goals">🏅 Challenges</button></div>
          <h3>Ways to do good</h3><small>Give sadaqah · feed the hungry · help the elderly · help stranded drivers · return lost items · pick up litter · greet people with salam · pray on time · donate to mosques · volunteer at Al Khair Charity · visit the sick · host neighbours.</small></div>
          <div class="card"><h3>📜 Recent good deeds</h3><div class="scroll tall">${S.deeds.slice(0, 40).map(d => `<div class="row"><span>${d.text}</span><b class="pos">+${d.h}</b></div>`).join('') || '<i>Your good deeds will appear here.</i>'}</div></div></div>`;
      }
      case 'inventory': {
        const items = Object.entries(S.inventory).filter(([k, n]) => n > 0 && FOOD[k]);
        const goods = Object.entries(S.goods).filter(([k, g]) => g.n > 0);
        return `<div class="grid2"><div class="card"><h3>🍽 Food & drink</h3>${items.length ? items.map(([k, n]) => `<div class="row"><span>${FOOD[k].icon} ${FOOD[k].name} ×${n}</span><button class="btn sm" data-eat="${k}">Eat</button></div>`).join('') : '<i>Empty. Buy food at groceries, cafés and restaurants.</i>'}${(g => g.length ? `<h3 style="margin-top:10px">🧺 Groceries for cooking</h3>${g.map(([k, n]) => `<div class="row"><span>${GROCERY[k].icon} <span>${GROCERY[k].name}</span> ×${n}</span></div>`).join('')}<small>Cook them at home: kitchen → Cook a meal.</small>` : '')(Object.entries(S.inventory).filter(([k, n]) => n > 0 && GROCERY[k]))}</div>
          <div class="card"><h3>🧺 Trade goods</h3>${goods.length ? goods.map(([k, g]) => `<div class="row"><span>${GOODS[k].name} ×${g.n}</span><b>avg ${fmtQAR(g.cost / g.n)}</b></div>`).join('') : '<i>None. Buy at Spice Route Traders (Souq), sell at Pearl market.</i>'}</div></div>`;
      }
      case 'vehicles': {
        return G.cars.page();
      }
      case 'properties': {
        return G.homes.page();
      }
      case 'business': {
        return G.shops.page();
      }
      case 'character': return `<div class="card"><h3>👤 Character studio</h3><p class="sub">Change your face, hair, beard, body, clothes and accessories on a rotating 3D preview. Save up to 8 characters and outfits.</p><div class="btns"><button class="btn" data-studio>Open the character studio</button></div></div>`;
      case 'settings': {
        const s = S.settings;
        const chk = (k, l) => `<label class="set"><input type="checkbox" data-set="${k}" ${s[k] ? 'checked' : ''}> ${l}</label>`;
        const rng = (k, l, min, max, step) => `<label class="set">${l} <input type="range" data-set="${k}" min="${min}" max="${max}" step="${step}" value="${s[k]}"></label>`;
        return `<div class="card langcard"><h3>🌐 Language</h3>${langButtons()}</div>${G.voice ? G.voice.card() : ''}<div class="grid2"><div class="card"><h3>Gameplay</h3>${chk('prayerAlerts', '🕌 Prayer time notifications')}${chk('ramadan', '🌙 Practise Ramadan now (the real one starts by itself)')}${chk('lockWeather', 'Lock current weather')}
          <label class="set">Graphics quality <select data-gfx>${['low', 'medium', 'high', 'ultra'].map(k => `<option value="${k}" ${s.quality === k ? 'selected' : ''}>${k[0].toUpperCase() + k.slice(1)}</option>`).join('')}</select></label>${G.net?.online ? '<p class="sub">🌐 Online: time of day and weather are shared by everyone in your session.</p>' : `<label class="set">Weather <select data-weather>${Object.entries(WEATHERS).map(([k, w]) => `<option value="${k}" ${G.sky.target === k ? 'selected' : ''}>${w.icon} ${w.label}</option>`).join('')}</select></label>
          <label class="set">Skip time <select data-skip><option value="">—</option><option value="60">+1 hour</option><option value="180">+3 hours</option><option value="sunset">To sunset</option><option value="night">To night</option><option value="morning">To morning</option></select></label>${rng('timeSpeed', 'Day length (speed)', 0.25, 4, 0.25)}`}
          ${rng('traffic', 'Traffic density', 0, 40, 1)}${rng('pedestrians', 'Pedestrian density', 0, 60, 1)}</div>
          <div class="card"><h3>Graphics & controls</h3>${chk('shadows', 'Dynamic shadows')}${chk('bloom', 'Bloom (glow at night)')}${rng('viewDist', 'View distance', 0.5, 1.5, 0.1)}${rng('sensitivity', this.touch || this.G.pad?.on ? 'Look sensitivity' : 'Mouse sensitivity', 0.3, 2.5, 0.1)}${chk('invertY', 'Invert Y axis')}<label class="set"><input type="checkbox" data-set="rumble" ${s.rumble !== false ? 'checked' : ''}> 🎮 Controller vibration</label>${G.input.pad ? `<p class="sub">🎮 <span>${G.pad.name} connected</span> · <button class="btn sm ghost" data-go="help">Controller buttons</button></p>` : ''}${rng('sound', 'Volume', 0, 1, 0.05)}
          <div class="btns"><button class="btn" data-act="save">💾 Save</button>${G.net?.online ? '<button class="btn" data-act="code">🔑 Recovery code</button><button class="btn danger" data-act="logout">Log out</button>' : '<button class="btn danger" data-act="newgame">New offline game</button>'}</div></div></div>`;
      }
      case 'help': if (this.touch) return this.padHelp() + TOUCH_HELP; return this.padHelp() + `<div class="grid2"><div class="card"><h3>On foot</h3><div class="keys">
        <div><kbd>W A S D</kbd> move</div><div><kbd>Shift</kbd> sprint</div><div><kbd>Ctrl</kbd> slow walk</div><div><kbd>Space</kbd> jump</div><div><kbd>Mouse</kbd> look around</div><div><kbd>Wheel</kbd> zoom camera</div><div><kbd>C</kbd> switch shoulder</div><div><kbd>E</kbd> interact / enter buildings / greet</div><div><kbd>F</kbd> enter / exit vehicle</div><div><kbd>P</kbd> photo mode</div></div></div>
        <div class="card"><h3>Driving</h3><div class="keys"><div><kbd>W / S</kbd> accelerate / brake & reverse</div><div><kbd>A / D</kbd> steer</div><div><kbd>Space</kbd> handbrake</div><div><kbd>C</kbd> driver's view / outside view</div><div><kbd>Q / R</kbd> indicators</div><div><kbd>X</kbd> hazard lights</div><div><kbd>H</kbd> horn</div><div><kbd>L</kbd> headlights</div></div>
        <h3>Menus</h3><div class="keys"><div><kbd>Tab</kbd> smartphone (drag the world with the mouse to look around)</div><div><kbd>B</kbd> gestures</div><div><kbd>M</kbd> map (click to set waypoint)</div><div><kbd>J</kbd> missions</div><div><kbd>G</kbd> good deeds</div><div><kbd>I</kbd> inventory</div><div><kbd>V</kbd> vehicles</div><div><kbd>T</kbd> / <kbd>Enter</kbd> chat (online)</div><div><kbd>K</kbd> microphone on / off (voice chat)</div><div><kbd>O</kbd> online & friends</div><div><kbd>Esc</kbd> close / pause</div></div><p class="sub">🎮 PS5, Xbox and other controllers work too: connect one and press a button.</p></div></div>`;
    }
    return '';
  }
  bindTab(m) {
    const G = this.G, S = G.state;
    m.querySelectorAll('[data-start]').forEach(b => b.onclick = () => G.missions.start(b.dataset.start));
    m.querySelectorAll('[data-qstart]').forEach(b => b.onclick = () => G.quests.start(+b.dataset.qstart));
    m.querySelectorAll('[data-qabort]').forEach(b => b.onclick = () => { G.quests.abort(); this.openPhone('missions'); });
    m.querySelectorAll('[data-qf]').forEach(b => b.onclick = () => { this.qFilter = b.dataset.qf; this.openPhone('missions'); });
    const qc = m.querySelector('[data-qcat]'); if (qc) qc.onchange = () => { this.qCat = qc.value; this.openPhone('missions'); };
    const net = G.net;
    if (net) {
      const cp = m.querySelector('[data-copy]'); if (cp) cp.onclick = () => { const v = m.querySelector('[data-link]').value; (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => this.toast('🔗 Invite link copied — send it to your friends!')).catch(() => { m.querySelector('[data-link]').select(); this.toast('Press Ctrl+C to copy the link.'); }); };
      const on = (sel, fn) => m.querySelectorAll(sel).forEach(b => b.onclick = () => fn(b));
      on('[data-mkroom]', () => { net.join(null, true); });
      on('[data-pubroom]', () => net.join('public'));
      on('[data-joincode]', () => { const v = m.querySelector('[data-code]').value.trim(); if (v) net.join(v.toUpperCase()); });
      on('[data-join]', b => net.join(b.dataset.join));
      on('[data-rooms]', () => net.send({ t: 'rooms' }));
      on('[data-addf]', b => { net.send({ t: 'friendAdd', name: b.dataset.addf }); this.toast('Friend request sent.'); });
      m.querySelectorAll('input').forEach(i => i.addEventListener('keydown', e => e.stopPropagation()));
    }
    m.querySelectorAll('[data-eat]').forEach(b => b.onclick = () => { G.eco.eat(b.dataset.eat); this.openPhone('inventory'); });
    m.querySelectorAll('[data-wp]').forEach(b => b.onclick = () => { const [x, z] = b.dataset.wp.split(',').map(Number); this.setWaypoint(x, z); });
    m.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
      const a = b.dataset.act;
      if (a === 'save') G.eco.save();
      if (a === 'abort') { G.missions.abort(); this.openPhone('missions'); }
      if (a === 'prayhere') { if (G.player.state !== 'foot') { this.toast('Stop and stand on foot to pray.'); return; } this.closeAll(); G.prayer.pray(G.mode === 'inside' && G.interiors.poi?.type === 'mosque', G.interiors.poi?.name); }
      if (a === 'code') { this.closeAll(); makeCode(G, !G.net.hasCode); }
      if (a === 'logout') this.confirm('Log out?', 'Your progress is saved on the server.', () => { G.eco.save(true); G.net.logout(); location.href = location.pathname; });
      if (a === 'newgame') this.confirm('Start a new game?', 'Your current progress will be erased.', () => { Economy.wipe(); location.reload(); });
    });
    m.querySelectorAll('[data-set]').forEach(inp => inp.oninput = () => {
      const k = inp.dataset.set; S.settings[k] = inp.type === 'checkbox' ? inp.checked : parseFloat(inp.value);
      G.applySettings();
    });
    const gq = m.querySelector('[data-gfx]'); if (gq) gq.onchange = () => { S.settings.quality = gq.value; S.settings.gfxUser = true; G.applyQuality(true); this.openPhone('settings'); };
    const ws = m.querySelector('[data-weather]'); if (ws) ws.onchange = () => G.sky.setWeather(ws.value);
    const sk = m.querySelector('[data-skip]'); if (sk) sk.onchange = () => { const v = sk.value; let add = 0; const t = S.time % 1440; if (v === 'sunset') add = (SUN.set - 5 - t + 1440) % 1440; else if (v === 'night') add = (20 * 60 - t + 1440) % 1440; else if (v === 'morning') add = (7 * 60 - t + 1440) % 1440; else add = +v; S.time += add; this.toast('⏩ Time skipped to ' + fmtTime(S.time)); };
    G.voice?.bind(m);
    if (this.tab === 'properties') G.homes.bind(m); if (this.tab === 'vehicles') G.cars.bind(m); if (this.tab === 'business') G.shops.bind(m);
    const sb = m.querySelector('[data-studio]'); if (sb) sb.onclick = () => openStudio(G);
  }

  // ---------- character customisation ----------
  characterHTML(shop) {
    const S = this.G.state, L = S.look;
    const owned = id => S.wardrobe.includes(id);
    return `<div class="grid2"><div class="card"><h3>${shop ? '🧵 Tailor & boutique' : '👤 Appearance'}</h3>
      <p class="sub">Buy ready-made outfits here. Face, hair, beard, body, shoes, watches and accessories are in the character studio.</p><button class="btn" data-studio>👤 Open the character studio</button>
      <p class="sub">In the studio, “Saved” keeps up to 8 outfits and 8 whole characters. The wardrobe in your home opens it too.</p></div>
      <div class="card"><h3>👘 Outfits</h3>${OUTFITS.map(o => `<div class="row"><span>${o.label}</span>${owned(o.id) ? `<button class="btn sm" data-wear="${o.id}">Wear</button>` : shop ? `<button class="btn sm" data-buyo="${o.id}">Buy ${fmtQAR(o.price)}</button>` : `<i>${fmtQAR(o.price)} at tailor</i>`}</div>`).join('')}</div></div>`;
  }
  openCharacter(shop) {
    this.modalOpen = 'menu';
    const m = this.showModal(`<div class="panel phone"><div class="ph"><h2>${shop ? 'Tailor & Boutique' : 'Character'}</h2><button class="x" data-close>✕</button></div><div class="tabbody">${this.characterHTML(shop)}</div></div>`, 'wide');
    this.bindCharacter(m, shop);
  }
  bindCharacter(m, shop) {
    const G = this.G, S = G.state;
    const refresh = () => { G.player.rebuild(S.look); if (G.net?.online) { clearTimeout(this._lookT); this._lookT = setTimeout(() => G.net.sendLook(), 600); } if (shop) this.openCharacter(true); };
    m.querySelectorAll('[data-skin]').forEach(b => b.onclick = () => { S.look.skin = b.dataset.skin; refresh(); });
    const sb = m.querySelector('[data-studio]'); if (sb) sb.onclick = () => openStudio(G, { tab: 'clothes' });
    m.querySelectorAll('[data-wear]').forEach(b => b.onclick = () => { const o = OUTFITS.find(q => q.id === b.dataset.wear); this.wear(o); refresh(); });
    m.querySelectorAll('[data-buyo]').forEach(b => b.onclick = async () => { const o = OUTFITS.find(q => q.id === b.dataset.buyo); const r = await G.eco.buy('outfit', o.id); if (r.ok) { if (!S.wardrobe.includes(o.id)) S.wardrobe.push(o.id); this.wear(o); refresh(); } });
  }
  openWardrobe() { openStudio(this.G, { tab: 'clothes' }); }
  wear(o) {
    const L = this.G.state.look;
    if (o.set.outfit === 'thobe' && L.outfit !== 'thobe') { L.head = 'ghutra'; L.female = false; L.beard = true; }
    if (o.set.outfit === 'casual') L.female = false;
    if (o.set.outfit === 'thobe' && !o.set.collar && (L.collar === 'sudani' || L.collar === 'arragi')) L.collar = 'qatari'; // a thobe from the shop after a Sudanese jalabiya
    Object.assign(L, o.set);
    if (o.set.head && L.outfit === 'abaya' && o.set.head !== 'shayla') { L.outfit = 'thobe'; L.cloth = '#f7f7f2'; L.female = false; }
  }

  refreshPhone(tab) { const C = this.G.cell; if (!C) return; C.refresh(tab); if (tab === 'online') { for (const a of ['friends', 'friend', 'gestures']) C.refresh(a); C.badges(); } }
  notify(html, buttons = [], secs = 20) {
    const box = $('notes'); if (!box) return; this.G.cell?.record(html.split(' ')[0], html.replace(/<[^>]*>/g, '').slice(html.indexOf(' ') + 1), '');
    const el = document.createElement('div'); el.className = 'note'; el.innerHTML = `<div>${html}</div><div class="nb"></div>`; for (const o of [...box.children]) if (o.firstChild.innerHTML === el.firstChild.innerHTML) o.remove(); // the same news once only
    const nb = el.querySelector('.nb'); const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
    for (const [label, fn] of buttons) { const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = label + (this.G.pad?.on ? (nb.children.length ? ' [←]' : ' [→]') : this.touch ? '' : nb.children.length ? ' [N]' : ' [Y]'); b.onclick = () => { close(); fn && fn(); }; nb.appendChild(b); }
    box.appendChild(el); this.G.audio.chime(0.3); setTimeout(close, secs * 1000);
  }

  // ---------- feedback ----------
  toast(text, secs = 3.5) { this.toastQ.push({ text, secs }); if (this.toastQ.length > 4) this.toastQ.shift(); }
  nextToast() {
    const t = this.toastQ.shift(); if (!t) return;
    const el = $('toast'); el.textContent = this.tt(t.text); el.classList.add('show'); this.toastShowing = true;
    clearTimeout(this._tt); this._tt = setTimeout(() => { el.classList.remove('show'); setTimeout(() => this.toastShowing = false, 250); }, t.secs * 1000);
  }
  moneyPop(a) { const el = document.createElement('div'); el.className = 'pop ' + (a < 0 ? 'neg' : 'pos'); el.textContent = (a < 0 ? '-' : '+') + fmtQAR(Math.abs(a)); $('moneybox').appendChild(el); setTimeout(() => el.remove(), 1800); }
  hasanatPop(h, text) {
    const el = document.createElement('div'); el.className = 'pop hpos'; el.textContent = '+' + h; $('hasbox').appendChild(el); setTimeout(() => el.remove(), 1800);
    const b = $('deedtoast'); b.innerHTML = `<b>💚 +${h} Hasanat</b><span>${text}</span>`; b.classList.add('show'); clearTimeout(this._dt); this._dt = setTimeout(() => b.classList.remove('show'), 3500);
  }
  missionBanner(title, text, good, bad) {
    this.G.cell?.record('📣', title, text || ''); const b = $('banner'); b.innerHTML = `<h1>${title}</h1><p>${this.tt(text)}</p>`; b.className = 'banner show ' + (good ? 'good' : bad ? 'bad' : '');
    clearTimeout(this._bt); this._bt = setTimeout(() => b.classList.remove('show'), 4200);
  }
  prayerBanner(p) {
    this.G.cell?.record('🕌', p.name, 'It is time to pray.');
    const b = $('banner'); b.innerHTML = `<h1>🕌 ${p.name} <span class="ar">${p.ar}</span></h1><p>It is time for ${p.name} prayer. Visit a nearby mosque, or pray from the phone menu${this.touch ? '' : ' (Tab)'}.</p>`; b.className = 'banner show prayer';
    clearTimeout(this._bt); this._bt = setTimeout(() => b.classList.remove('show'), 6000);
  }
  flash(color) { const f = $('flash'); f.style.background = color; f.style.opacity = 1; setTimeout(() => f.style.opacity = 0, 80); }
  fade(mid, hold = 0.4) {
    const f = $('fader'); f.style.opacity = 1; this.G.fading = true;
    setTimeout(() => { try { mid(); } catch (e) { console.error(e); } setTimeout(() => { f.style.opacity = 0; this.G.fading = false; }, hold * 1000); }, 350);
  }
  prompt(text, key = 'E', progress = null) {
    const el = $('prompt');
    if (!text) { el.classList.add('hidden'); return; }
    this.promptKey = key; el.classList.remove('hidden'); el.innerHTML = `${(this.G.pad?.on && this.G.pad.keyGlyph(key)) || `<kbd>${this.touch ? keyIcon(key) : key}</kbd>`} ${text}${progress !== null ? `<div class="pbar"><i style="width:${progress * 100}%"></i></div>` : ''}`;
  }
  bubble(npc, text, secs = 3, raw = false) { // raw = written by a player
    const el = document.createElement('div'); el.className = 'bubble'; if (raw) el.setAttribute('translate', 'no'); el.textContent = text; $('bubbles').appendChild(el);
    for (const b of this.bubbles) if (b.npc === npc) b.t = 0; // a new sentence takes the place of the last one
    this.bubbles.push({ npc, el, t: secs });
  }
  updateBubbles(dt) {
    const cam = this.G.camera;
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i]; b.t -= dt;
      if (b.t <= 0 || !b.npc.root.parent) { b.el.remove(); this.bubbles.splice(i, 1); continue; }
      const p = this._v.set(b.npc.pos.x, b.npc.pos.y + 2.2, b.npc.pos.z).project(cam);
      const vis = p.z < 1 && !(this.G.mode === 'inside' && this.G.npcs.list.includes(b.npc));
      b.el.style.display = vis ? 'block' : 'none';
      const sx = (p.x * 0.5 + 0.5) * innerWidth, hw = (b.w ||= b.el.offsetWidth) / 2 + 6, x = sx > 0 && sx < innerWidth ? Math.max(hw, Math.min(innerWidth - hw, sx)) : sx; // a bubble of somebody on the screen never sticks out
      b.el.style.transform = `translate(${x}px, ${(-p.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
    }
  }
}
