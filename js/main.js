// Doha Life — bootstrap and main loop
import { Blobs } from './blobs.js';
import { makeCode, showCode } from './account.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { wetComposer } from './wet.js';
import { cityU } from './citymat.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { GradePass } from './grade.js';
import { World } from './world.js';
import { SkySystem } from './sky.js';
import { Input } from './input.js';
import { Pad } from './pad.js';
import { Player } from './player.js';
import { CameraRig } from './camera.js';
import { VehicleManager } from './vehicles.js';
import { Cars } from './garage.js';
import { Shops } from './business.js';
import { Traffic } from './traffic.js';
import { NPCManager } from './npcs.js';
import { Crowd } from './crowd.js';
import { Cart } from './cart.js';
import { Economy, defaultState, mergeState } from './economy.js';
import { Quests } from './quests.js';
import { Net, keepLook, lastLook } from './net.js';
import { offlineTitle, titleNote } from './offline.js';
import { openStudio } from './studio.js';
import { applyQuality } from './quality.js';
import { Deeds } from './deeds.js';
import { Missions } from './missions.js';
import { Prayer } from './prayer.js';
import { SUN } from './config.js';
import { Calendar } from './calendar.js';
import { Goals } from './goals.js';
import { Festival } from './festival.js';
import { Interiors } from './interiors.js';
import { Homes } from './homes.js';
import { UI } from './ui.js';
import { Nav } from './nav.js';
import { Social } from './social.js';
import { School } from './school.js';
import { Hospital } from './hospital.js';
import { Voice } from './voice.js';
import { Cell } from './cell.js';
import { Admin } from './admin.js';
import { Interact } from './interact.js';
import { Audio } from './audio.js';
import { setAnisotropy } from './textures.js';
import { SKIN } from './character.js';
import { fmtQAR } from './util.js';
import { Touch, isPhone, useDeviceGfx, saveDeviceGfx } from './touch.js';

const G = window.G = { clock: { total: 0 }, timeScale: 1, mode: 'outside', env: { night: 0, day: 1, wind: 0.5, rain: 0, sand: 0, wet: 0 }, focus: new THREE.Vector3(), running: false, state: defaultState() };
const $ = id => document.getElementById(id);
G.phone = isPhone(); useDeviceGfx(G, G.state);

function setLoad(p, text) { $('loadbar').style.width = Math.round(p * 100) + '%'; $('loadtext').textContent = text; }

async function boot() {
  const renderer = new THREE.WebGLRenderer({ antialias: !G.phone, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  $('game').appendChild(renderer.domElement);
  setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.2, 16000);
  camera.position.set(400, 60, -3000);
  Object.assign(G, { renderer, scene, camera });
  // post processing
  const composer = new EffectComposer(renderer);
  const scenePass = new RenderPass(scene, camera); composer.addPass(scenePass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.25, 0.5, 1.2);
  const ao = new GTAOPass(scene, camera, innerWidth, innerHeight); ao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 12 }); ao.blendIntensity = 0.85; ao.enabled = false;
  composer.addPass(ao); composer.addPass(bloom); composer.addPass(new OutputPass()); const grade = G.grade = new GradePass(); composer.addPass(grade); const smaa = new SMAAPass(innerWidth, innerHeight); smaa.enabled = false; composer.addPass(smaa); Object.assign(G, { ao, smaa });
  G.composer = composer; G.bloom = bloom; G.wet = wetComposer(G, composer, scenePass); // wet roads and the sea mirror the city
  grade.watch(G, scenePass); // sun rays and lens flare read the depth of the frame right after the city is drawn
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); G.ui?.onResize(); });

  G.input = new Input(renderer.domElement); G.input.enabled = false; G.pad = new Pad(G);
  G.audio = new Audio(G);
  G.ui = new UI(G); G.nav = new Nav(G); G.social = new Social(G); G.school = new School(G); G.hospital = new Hospital(G); G.voice = new Voice(G); G.cell = new Cell(G); G.admin = new Admin(G);
  G.sky = new SkySystem(G);
  G.world = new World(G);
  scene.add(G.world.group);
  try { [G.catalog, G.life] = await Promise.all(['catalog', 'life'].map(n => fetch(`data/${n}.json`).then(r => r.json()))); await G.world.build(setLoad); } catch (e) { console.error(e); $('loading').onclick = () => location.reload(); throw Object.assign(new Error('The city could not be loaded. Connect to the internet, then tap here to try again.'), { plain: true }); }
  applyCatalog();
  G.vehicles = new VehicleManager(G);
  G.cam = new CameraRig(G);
  G.cal = new Calendar(G); G.goals = new Goals(G);
  G.eco = new Economy(G);
  G.prayer = new Prayer(G);
  G.interiors = new Interiors(G); G.homes = new Homes(G); G.cars = new Cars(G); G.shops = new Shops(G);
  G.traffic = new Traffic(G);
  G.npcs = new NPCManager(G); G.crowd = new Crowd(G); G.cart = new Cart(G);
  G.deeds = new Deeds(G); G.deeds.buildLitter();
  G.missions = new Missions(G); G.fest = new Festival(G);
  G.quests = new Quests(G); await G.quests.load();
  G.net = new Net(G);
  G.interact = new Interact(G); G.touch = new Touch(G);
  homePos(G.state); G.player = new Player(G); G.player.teleport(G.state.pos.x, 0.1, G.state.pos.z, G.state.pos.yaw); applyQuality(G);
  G.player.char.root.visible = false;
  setLoad(0.96, 'Warming up shaders');
  // warm up: render a frame from the start position
  G.focus.copy(G.player.pos);
  G.env = G.sky.update(0.016, G.state.time);
  renderer.compile(scene, camera);
  setLoad(1, 'Ready');
  $('loading').classList.add('hidden');
  showTitle();
  requestAnimationFrame(loop);
}

// saves from the older invented map start at the Corniche next to Souq Waqif
function homePos(S) {
  if (S.mapv === 2 && S.pos && G.world.isLand(S.pos.x, S.pos.z)) return; const W = G.world, s = W.at('spawn'), p = W.freeSpot(s.x, s.z), r = W.lanePoint(p.x, p.z); S.mapv = 2; S.hidden = S.hidden || []; S.pos = { x: p.x, z: p.z, yaw: Math.PI }; S.carPos = r ? { x: r.x, z: r.z, h: r.h } : { x: p.x + 5, z: p.z, h: 0 };
}
// go somewhere far away: fade, stream the streets in, then appear on the pavement
G.travel = (x, z, text = '🚕 You have arrived. Shukran!') => new Promise(done => {
  const f = $('fader'); f.style.opacity = 1; G.fading = true; G.input.enabled = false;
  setTimeout(async () => { const W = G.world; G.focus.set(x, 0, z); G.loadingArea = true; try { await W.prepare(x, z, 1); } finally { G.loadingArea = false; } const s = G.deeds.sidewalkSpot({ x, z }, 0, 14) || W.freeSpot(x, z), t = { x: s.x, z: s.z }; W.col.resolve(t, 0.5, 0.1, 1.8); G.traffic.clear(); G.player.teleport(t.x, W.heightAt(t.x, t.z), t.z, s.nx !== undefined ? Math.atan2(-s.nx, -s.nz) : 0); f.style.opacity = 0; G.fading = false; G.input.enabled = true; if (text) G.ui.toast(text, 4); done(); }, 380);
});

// businesses for sale come from the shared price list, so the game and the server always agree
function applyCatalog() {
  for (const [id, , , , , extra] of G.catalog.pois) {
    const p = G.world.pois.find(q => q.id === id); if (!p) continue;
    if (extra && extra.biz) { p.business = { price: extra.biz[0], income: extra.biz[1] }; if (extra.bizType) p.bizType = extra.bizType === 'supermarket' ? 'grocery' : extra.bizType; }
  }
}

// ---------- online: login, character creation, joining a session ----------
const roomParam = () => new URLSearchParams(location.search).get('room');
let authMode = 'register';
const AUTH_GO = { login: 'Log in & play', register: 'Create account & play', reset: 'Set new password & play' };
function showAuth(mode, err = '') {
  authMode = mode;
  $('authBox').classList.remove('hidden'); $('titlebtns').classList.add('hidden');
  $('tabLogin').classList.toggle('on', mode === 'login'); $('tabReg').classList.toggle('on', mode === 'register');
  $('authGo').textContent = AUTH_GO[mode]; const rs = mode === 'reset'; $('authCodeRow').classList.toggle('hidden', !rs); $('authHelp').classList.toggle('hidden', !rs); $('authForgot').classList.toggle('hidden', mode !== 'login'); $('authCode').required = rs; $('authPassL').textContent = rs ? 'New password' : 'Password';
  $('authPass').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  $('authErr').textContent = err;
}
async function goOnline() {
  $('authErr').textContent = ''; titleNote(''); $('btnOnline').disabled = true; $('btnOnline').textContent = 'Connecting…';
  try { await G.net.ready(t => { $('btnOnline').textContent = t; }); const w = await G.net.connect(); enterOnline(w); }
  catch (e) { if (e.offline) titleNote('📴 ' + e.message); else if (!G.net.hasToken) showAuth('login', e.message); else { $('authErr').textContent = e.message; showAuth('login', e.message); } }
  $('btnOnline').disabled = false; $('btnOnline').textContent = '🌐 Play Online';
}
function bindAuth() {
  $('btnOnline').onclick = () => G.net.hasToken || !navigator.onLine ? goOnline() : showAuth('register');
  $('tabLogin').onclick = () => showAuth('login'); $('tabReg').onclick = () => showAuth('register');
  $('authForgot').onclick = () => { $('authPass').value = ''; showAuth('reset'); };
  $('authBack').onclick = () => { if (authMode === 'reset') { showAuth('login'); return; } $('authBox').classList.add('hidden'); $('titlebtns').classList.remove('hidden'); };
  $('authName').value = G.net.savedName;
  $('authForm').onsubmit = async e => {
    e.preventDefault(); $('authErr').textContent = ''; $('authGo').disabled = true;
    const label = $('authGo').textContent;
    try { await G.net.ready(t => { $('authGo').textContent = t; }); $('authGo').textContent = label; const d = await G.net.auth(authMode, $('authName').value.trim(), $('authPass').value, $('authCode').value); $('authPass').value = $('authCode').value = ''; if (d.recovery) await showCode(d.recovery, d.name, authMode === 'reset' ? 'Password changed. Here is your new recovery code' : undefined); const w = await G.net.connect(); enterOnline(w); }
    catch (err) { $('authErr').textContent = err.message; $('authGo').textContent = label; }
    $('authGo').disabled = false;
  };
  const code = roomParam(); if (code) { $('inviteNote').textContent = '📨 You were invited to session ' + code.toUpperCase().slice(0, 8) + '. Choose Play Online to join.'; }
}
function enterOnline(w) {
  const st = mergeState(w.st); if (st.created) keepLook(st.look);
  const code = () => { if (!G.net.hasCode) setTimeout(() => { if (G.running && !G.ui.modalOpen) makeCode(G, true); }, 6000); };
  if (st.created) { start(st, false).then(() => { G.net.join(roomParam() || 'public'); code(); }); return; }
  G.state = st; homePos(st); $('title').classList.add('hidden');
  openStudio(G, { first: true, done: () => { st.created = true; start(st, true).then(() => { G.net.sendLook(); G.net.join(roomParam() || 'public'); }); } });
}
G.applyQuality = changed => { applyQuality(G, changed); saveDeviceGfx(G); };

function showTitle() {
  $('title').classList.remove('hidden'); bindAuth();
  const has = Economy.hasSave();
  $('btnContinue').classList.toggle('hidden', !has);
  $('btnContinue').onclick = () => start(Economy.load());
  $('btnNew').onclick = () => { if (has && !confirm('Start a new game? Your saved progress will be replaced.')) return; Economy.wipe();
    const st = defaultState(); Object.assign(st.look, lastLook() || {}); G.state = st; homePos(st); $('title').classList.add('hidden');
    openStudio(G, { first: true, done: () => { st.created = true; start(st, true).then(() => G.eco.save(true)); } });
  };
  offlineTitle();
}

async function start(state, fresh = false) {
  G.state = state || defaultState(); useDeviceGfx(G, G.state); homePos(G.state); $('loading').classList.remove('hidden'); $('title').classList.add('hidden'); setLoad(0.5, 'Loading your neighbourhood'); G.loadingArea = true; await G.world.prepare(G.state.pos.x, G.state.pos.z, 1, p => setLoad(0.3 + p * 0.7, 'Loading your neighbourhood')); G.loadingArea = false; $('loading').classList.add('hidden');
  $('title').classList.add('hidden');
  G.audio.init();
  const S = G.state;
  G.player.rebuild(S.look); G.player.char.root.visible = true;
  G.player.teleport(S.pos.x, G.world.heightAt(S.pos.x, S.pos.z), S.pos.z, S.pos.yaw);
  G.cam.yaw = S.pos.yaw; G.cam.pitch = 0.15;
  G.cars.start(); const rec = S.vehicles.find(v => v.id === S.activeCar);
  if (rec && !rec.at) { const q = freeParking(S.carPos); G.vehicles.spawnOwned(rec, q.x, q.z, q.h); }
  G.applySettings();
  G.ui.initHUD();
  G.input.enabled = true; G.input.lock();
  G.running = true;
  if (fresh) {
    setTimeout(() => {
      G.ui.missionBanner('Ahlan wa sahlan!', 'Welcome to Doha. You have QAR 5,000 and a whole city to explore.', true);
      setTimeout(() => G.missions.start('welcome'), 2500);
    }, 600);
  } else G.ui.toast('Welcome back! Ahlan wa sahlan.');
  G.saveTimer = 0;
}

G.applySettings = () => {
  const s = G.state.settings;
  applyQuality(G); saveDeviceGfx(G);
  G.npcs.setCount(s.pedestrians);
  G.traffic.target = s.traffic;
  G.audio.setVolume(s.sound); G.voice?.setVol();
  G.timeScale = G.net?.online ? 1 : (s.timeSpeed || 1);
  G.scene.traverse(o => { if (o.material && o.material.needsUpdate !== undefined && o.isMesh && o.receiveShadow) { } });
};

G.onEnterVehicle = (v) => {
  if (v.recId) G.state.activeCar = v.recId;
  G.cam.yaw = v.heading;
  G.ui.prompt(null);
};
G.onExitVehicle = (v) => { G.cam.yaw = v.heading; };
G.onWasted = () => {
  G.ui.missionBanner('You were badly hurt', 'Paramedics took you to Doha General Hospital.', false, true);
  if (G.missions.active) G.missions.fail('you were hurt');
  setTimeout(() => G.ui.fade(() => {
    const h = G.world.pois.find(p => p.type === 'hospital'); const far = Math.hypot(h.x - G.player.pos.x, h.z - G.player.pos.z) > 350;
    const fee = G.eco.penalty(200, 'Hospital bill');
    G.state.health = 100; G.state.stamina = 100;
    G.player.state = 'foot'; G.player.vehicle = null;
    if (far) G.travel(h.x, h.z, null); else G.player.teleport(h.x, G.world.heightAt(h.x, h.z), h.z, h.rot);
    G.ui.toast(`🏥 You recovered, Alhamdulillah. Hospital bill: ${fmtQAR(fee)}.`, 5);
  }, 1), 2500);
};
G.onPedestrianHit = (n, speed) => {
  G.ui.bubble(n, 'Aaah!', 1.5);
  const fine = 500;
  G.eco.penalty(fine, 'Traffic fine');
  G.ui.toast(`🚓 Reckless driving! You hit a pedestrian (they will be okay). Traffic fine: ${fmtQAR(fine)}. Please drive carefully.`, 6);
  G.audio.error();
};

// keep a parked car clear of trees and posts, with room to drive away
function freeParking(q) {
  const W = G.world, t = { x: 0, z: 0 }, ok = (x, z, h) => { for (const [d, r] of [[-1.7, 1.05], [0, 1.05], [1.7, 1.05], [3.6, 1], [5.4, 1]]) { const a = t.x = x + Math.sin(h) * d, b = t.z = z + Math.cos(h) * d; W.col.resolve(t, r, 0.1, 1.6); if (Math.hypot(t.x - a, t.z - b) > 0.02 || !W.isLand(a, b)) return false; } return true; };
  for (let r = 0; r <= 14; r += 1) for (let k = 0; k < (r ? 12 : 1); k++) { const x = q.x + Math.sin(k / 12 * 6.283) * r, z = q.z + Math.cos(k / 12 * 6.283) * r; for (const dh of [0, Math.PI, 0.5, -0.5, 1.57, -1.57]) if (ok(x, z, q.h + dh)) return { x, z, h: q.h + dh }; }
  return q;
}
// spawn the player's car on the closest road lane
G.callCar = async (id, free = false) => {
  const rec = G.cars.rec(id); if (!rec) return;
  if (G.mode === 'inside') { G.ui.toast('Step outside first.'); return; }
  if (G.player.vehicle) { G.ui.toast('You are already in a vehicle.'); return; }
  const p = G.player.pos; if (!G.world.lanePoint(p.x, p.z)) { G.ui.toast('No street nearby for the valet. Walk closer to a road.'); return; }
  const old = G.cars.live(id); if (old) await G.cars.report(old, true); const r = await G.cars.act('ctake', { car: id, free }); if (!r.ok) return;
  const v = G.cars.deliver(id); G.ui.closeAll(); if (r.d.amt) G.ui.moneyPop(-r.d.amt); if (v) G.ui.toast(`🔑 Your ${v.model.brand} ${v.model.name} has been delivered nearby.`);
};

let photo = false;
function globalKeys() {
  const inp = G.input, ui = G.ui; if (G.homes.keys()) return;
  if (inp.pressed('Escape')) {
    if (photo) { photo = false; document.body.classList.remove('photo'); }
    else if (ui.modalOpen) ui.closeAll(); else if (G.cell.on) G.cell.close(); else G.cell.open('home');
    inp.consume('Escape');
  }
  if (ui.modalOpen === 'map' && inp.pressed('KeyM')) { ui.closeAll(); return; }
  if (ui.modalOpen) { if (inp.pressed('Tab')) ui.closeAll(); return; }
  const note = document.querySelector('#notes .note:not(.out):last-child');
  if (note && inp.pressed('KeyY')) note.querySelectorAll('button')[0]?.click();
  if (note && inp.pressed('KeyN')) note.querySelectorAll('button')[1]?.click();
  if (inp.pressed('KeyT') || inp.pressed('Enter')) { G.net.openChat(); return; }
  ui.byKey = true; if (inp.pressed('KeyO')) ui.openPhone('online'); if (inp.pressed('KeyB')) ui.openPhone('gestures');
  if (inp.pressed('Tab')) ui.openPhone();
  if (inp.pressed('KeyM')) ui.openMap();
  if (inp.pressed('KeyJ')) ui.openPhone('missions');
  if (inp.pressed('KeyG')) ui.openPhone('deeds');
  if (inp.pressed('KeyI')) ui.openPhone('inventory');
  if (inp.pressed('KeyV')) ui.openPhone('vehicles'); ui.byKey = false;
  if (inp.pressed('KeyK')) G.voice.key();
  if (inp.pressed('KeyP') || (photo && inp.pressed('Mouse0'))) {
    if (!photo) { photo = true; document.body.classList.add('photo'); }
    else { G.missions.takePhoto(); photo = false; setTimeout(() => document.body.classList.remove('photo'), 150); }
  }
}

const clock = new THREE.Clock();
let fpsT = 0, fpsN = 0, slow = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  G.clock.total += dt;
  const S = G.state; G.touch?.update(); G.pad?.poll(dt); if (G.studio) { G.studio.frame(dt); G.input.endFrame(); return; }
  if (G.running && !G.loadingArea) {
    globalKeys();
    // game time: 1 real second = 1 game minute (x timeSpeed)
    S.time += dt * G.timeScale;
    if (S.time >= 1440) { S.time -= 1440; S.day++; G.eco.dailyTick(); G.deeds.resetLitter(); }
    G.focus.copy(G.player.vehicle ? G.player.vehicle.pos : G.player.pos);
    G.env = G.sky.update(dt, S.time);
    if (G.mode === 'inside') {
      G.sky.sun.intensity = 0; G.sky.hemi.intensity = 0.25; G.sky.moonLight.intensity = 0;
      G.sky.sky.visible = false; G.scene.background = new THREE.Color(0x15120e); G.scene.fog.near = 500; G.scene.fog.far = 2000;
      G.sky.rain.visible = false; G.sky.splash.visible = false; G.sky.bolt.visible = false; G.sky.sand.visible = false; G.sky.stars.visible = false; G.sky.moon.visible = false;
      G.renderer.toneMappingExposure = 0.72; G.scene.environmentIntensity = 0.3; if (G.bloom) G.bloom.strength = 0.06;
    } else { G.sky.stars.visible = true; G.sky.moon.visible = true; if (G.bloom) G.bloom.strength = 0.25; }
    G.player.update(dt);
    G.traffic.update(dt);
    G.vehicles.update(dt);
    G.npcs.update(dt); G.crowd.update(dt); G.cart.update(dt);
    G.deeds.update(dt);
    G.missions.update(dt);
    G.quests.update(dt);
    G.net.update(dt);
    (G.blobs ||= new Blobs(G)).update();
    G.prayer.update();
    G.interact.update(dt); G.social.update(dt); G.school.update(dt); G.hospital.update(dt); G.voice.update(dt); G.homes.update(dt); G.cars.update(dt); G.shops.update(dt);
    G.world.update(dt, G.env);
    G.cam.update(dt);
    G.audio.update(dt);
    G.nav.update(dt); G.ui.update(dt); G.cell.update(dt); G.goals.update(dt); G.fest.update(dt);
    // stats
    G.saveTimer += dt; if (G.saveTimer > (G.net.session ? 90 : 20)) { G.saveTimer = 0; if (G.player.state === 'foot' || G.player.state === 'drive') G.eco.save(true); }
  } else if (G.loadingArea) { return; } else {
    // title screen: slow orbit over the city
    const t = G.clock.total * 0.03;
    if (G.creating) {
      const p = G.player.pos; G.camera.position.set(p.x + 0.85, p.y + 1.5, p.z + 3.4); G.camera.lookAt(p.x + 0.85, p.y + 1, p.z); G.focus.copy(p);
      G.player.char.root.position.copy(p); G.player.char.root.rotation.y = Math.sin(G.clock.total * 0.6) * 0.5; G.player.char.update(dt, { mode: 'move', speed: 0 });
    } else {
      const b = G.world.at('dohatower'); G.camera.position.set(b.x + 420 + Math.cos(t) * 260, 70 + Math.sin(t * 0.7) * 20, b.z + 900 + Math.sin(t) * 200);
      G.camera.lookAt(b.x - 60, 95, b.z); G.focus.set(b.x, 0, b.z + 100);
    }
    if (G.sky) { G.env = G.sky.update(dt, G.creating ? 9 * 60 : SUN.set); if (G.world.meshes) G.world.update(dt, G.env); }
  }
  { const m = !!(G.useComposer && G.wet.steps && G.mode !== 'inside'); G.wet.enabled = m; cityU.uMirror.value = m ? 1 : 0; }
  if (G.useComposer) { G.grade.update(G); G.composer.render(); } else G.renderer.render(G.scene, G.camera);
  G.input.endFrame();
  fpsN++; fpsT += dt; if (fpsT > 1) {
    $('fps').textContent = fpsN + ' fps';
    if (G.running && !document.hidden && document.hasFocus() && G.mode !== 'inside') { // keep slower computers smooth
      slow = fpsN < 30 ? slow + 1 : Math.max(0, slow - 1); const st = S.settings, o = ['low', 'medium', 'high', 'ultra'], k = o.indexOf(st.quality);
      if (slow > 9 && k > 0 && !st.gfxUser) { slow = 0; st.quality = o[k - 1]; applyQuality(G, true); G.ui.toast('⚙ Graphics set to ' + o[k - 1] + ' for smoother play. You can change this in Settings.', 6); }
    }
    fpsN = 0; fpsT = 0; }
}

// keep the connection alive while the tab is in the background; save when leaving
setInterval(() => { if (document.hidden && G.running && G.net?.online) G.net.sendState(); }, 5000);
addEventListener('pagehide', () => { if (G.running) G.eco.save(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.running) G.eco.save(true); }); // phones close apps without asking

boot().catch(e => { console.error(e); $('loadtext').textContent = e.plain ? e.message : 'Failed to start: ' + e.message; });
