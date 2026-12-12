// Missions & activities: story intro, delivery & taxi jobs, desert challenge, raceway, photography, hidden gems, community work
import * as THREE from 'three';
import { Character, randomLook } from './character.js';
import { Vehicle, PAINTS } from './vehicles.js';
import { fmtQAR, clamp, damp } from './util.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Missions {
  constructor(G) {
    this.G = G; this.active = null; this.flags = {}; this.timer = 0; this.racers = [];
    this.photoMode = false;
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(7, 0.35, 8, 40), this.ringMat); this.ring.visible = false; G.scene.add(this.ring);
  }
  get S() { return this.G.state; }
  poiBy(fn) { return this.G.world.pois.find(fn); }
  poisBy(fn) { return this.G.world.pois.filter(fn); }

  // ---------- catalogue for the Missions menu ----------
  catalogue() {
    const S = this.S, done = S.missions.done;
    const W = this.G.world;
    const list = [
      { id: 'welcome', cat: 'Story', title: 'Marhaba, Doha!', desc: 'Greet someone, find Souq Waqif and try a karak tea.', reward: 'QAR 300 · 15 Hasanat', avail: !done.welcome },
      { id: 'firstdrive', cat: 'Story', title: 'Keys to the City', desc: 'Drive your Oryx Sedra to The Pearl and Katara.', reward: 'QAR 600', avail: !!done.welcome && !done.firstdrive },
      { id: 'findwork', cat: 'Story', title: 'Finding Work', desc: 'Visit the Doha Jobs Center to unlock jobs.', reward: 'QAR 200', avail: !!done.welcome && !done.findwork },
      { id: 'mosquevisit', cat: 'Story', title: 'The House of Allah', desc: 'Visit a mosque and pray.', reward: 'Hasanat', avail: !done.mosquevisit },
      { id: 'home', cat: 'Story', title: 'A Place to Call Home', desc: 'Visit Doha Homes Realty to browse properties.', reward: 'QAR 100', avail: !!done.findwork && !done.home },
      { id: 'delivery', cat: 'Jobs', title: 'Food Delivery', desc: 'Pick up orders from restaurants and deliver them across Doha. Faster = bigger tips.', reward: 'QAR 60–250 per order', avail: true, repeat: true },
      { id: 'taxi', cat: 'Jobs', title: 'Rawa Taxi Driver', desc: 'Go to the Rawa Taxi Depot (downtown), get in a taxi and drive passengers.', reward: 'Fares + tips', avail: true, repeat: true, noStart: true },
      { id: 'dunes', cat: 'Challenges', title: 'Desert Dune Challenge', desc: 'Race through 8 checkpoints in the dunes west of the city. An SUV helps!', reward: 'QAR 2,500', avail: true, repeat: true },
      { id: 'race', cat: 'Challenges', title: 'Doha Desert Raceway GP', desc: '2 laps against 3 rivals on the legal racetrack. A track car is provided.', reward: 'Up to QAR 6,000', avail: true, repeat: true },
      { id: 'cleanup', cat: 'Community', title: 'Clean Doha', desc: 'Pick up 10 pieces of litter in parks, the MIA Park or Katara beach.', reward: '60 Hasanat', avail: true, repeat: true },
      { id: 'foodbaskets', cat: 'Community', title: 'Food Baskets for Families', desc: 'Collect baskets at Al Khair Charity Center and deliver them to 3 families.', reward: '120 Hasanat', avail: true, repeat: true },
      { id: 'iftar', cat: 'Community', title: 'Share Iftar', desc: 'Ramadan only: hand out iftar boxes to fasting workers at the Grand Mosque before Maghrib.', reward: '150 Hasanat', avail: S.settings.ramadan, repeat: true },
    ];
    return list;
  }
  progressList() {
    const S = this.S, W = this.G.world;
    return [
      { title: '📸 Capture Doha', text: `${S.photos.length}/${W.landmarks.length} landmarks photographed (press P near a landmark)` },
      { title: '💎 Hidden Gems', text: `${S.hidden.length}/${W.hidden.length} hidden places discovered` },
      { title: '🏪 Business Empire', text: `${S.businesses.length} businesses owned` },
      { title: '🧺 Souq Merchant', text: `Trading profit: ${fmtQAR(S.stats.tradeProfit || 0)}` },
    ];
  }

  start(id, opts = {}) {
    const G = this.G;
    if (this.active) { G.ui.toast('Finish or abandon your current activity first (J → Abandon).'); return false; }
    const m = { id, step: 0, t: 0, data: {}, quest: !!opts.quest };
    switch (id) {
      case 'welcome': m.title = 'Marhaba, Doha!'; break;
      case 'firstdrive': m.title = 'Keys to the City'; break;
      case 'findwork': m.title = 'Finding Work'; break;
      case 'mosquevisit': m.title = 'The House of Allah'; break;
      case 'home': m.title = 'A Place to Call Home'; break;
      case 'delivery': if (!this.setupDelivery(m)) return false; break;
      case 'dunes': m.title = 'Desert Dune Challenge'; this.setupDunes(m); break;
      case 'race': m.title = 'Doha Desert Raceway GP'; m.data.cp = 0; break;
      case 'cleanup': m.title = 'Clean Doha'; m.data.count = 0; this.G.deeds.resetLitter(); break;
      case 'foodbaskets': m.title = 'Food Baskets for Families'; break;
      case 'iftar': m.title = 'Share Iftar'; break;
      default: return false;
    }
    this.flags = {};
    this.active = m; G.ui.closeAll();
    if (!m.quest) G.ui.missionBanner(m.title, 'Activity started');
    G.audio.chime(0.6);
    return true;
  }
  abort() { if (!this.active) return; this.cleanupActive(); this.G.ui.toast('Mission abandoned.'); this.active = null; }
  cleanupActive() {
    const m = this.active; if (!m) return;
    for (const r of this.racers) this.G.vehicles.remove(r.v); this.racers = [];
    if (m.data.passenger) { m.data.passenger.root.parent?.remove(m.data.passenger.root); }
    if (m.data.pedNpc) this.G.npcs.remove(m.data.pedNpc);
    if (m.data.workers) m.data.workers.forEach(n => this.G.npcs.remove(n));
    this.ring.visible = false; this.G.cutscene = false;
  }
  complete(money = 0, hasanat = 0, text = '') {
    const G = this.G, m = this.active;
    G.eco.activity(m.id, money, hasanat, text || m.title);
    if (m.id === 'delivery') G.quests?.emit('delivery');
    G.ui.missionBanner(m.title, `Mission complete${money ? ' · +' + fmtQAR(money) : ''}${hasanat ? ' · +' + hasanat + ' Hasanat' : ''}`, true);
    G.audio.success();
    this.cleanupActive(); this.active = null;
    G.quests?.emit('act:' + m.id);
    G.eco.save(true);
  }
  fail(reason) { const id = this.active.id; this.G.ui.missionBanner(this.active.title, 'Failed — ' + reason, false, true); this.G.audio.error(); this.cleanupActive(); this.active = null; this.G.quests?.emit('actfail:' + id); }

  onEvent(e, data) {
    this.flags[e] = true;
    const m = this.active;
    if (e === 'litter' && m && m.id === 'cleanup') { m.data.count++; if (m.data.count >= 10) this.complete(0, 60, 'Cleaned up public spaces in Doha'); }
    if (e === 'prayed') this.flags.prayed = true;
    this.G.quests?.emit(e, data);
  }

  // ---------- jobs ----------
  setupDelivery(m) {
    const G = this.G, P = G.player.pos;
    const all = this.poisBy(p => p.type === 'restaurant' || p.type === 'cafe').sort((a, b) => dist(a, P) - dist(b, P)), near = all.filter(p => dist(p, P) < 1600), rest = near.length ? near : all.slice(0, 1);
    if (!rest.length) { G.ui.toast('No restaurants nearby.'); return false; }
    const pick = rest[Math.floor(Math.random() * rest.length)];
    const drop = null; // the customer's street is chosen at pick-up, when the area is loaded
    m.title = 'Food Delivery'; m.data = { pick, drop, d: 0, dish: ['machboos', 'shawarma platter', 'grilled hammour', 'karak & luqaimat', 'harees', 'thareed'][Math.floor(Math.random() * 6)] };
    return true;
  }
  startTaxiShift(v) {
    const G = this.G;
    if (this.active && this.active.id !== 'taxi') { G.ui.toast('Finish your current mission before starting a taxi shift.'); return false; }
    if (!this.active) {
      this.active = { id: 'taxi', title: 'Rawa Taxi Shift', step: 0, t: 0, data: { fares: 0, earned: 0 } };
      G.ui.missionBanner('Rawa Taxi Shift', 'Drive safely · Passengers rate your driving');
    }
    v.missionCar = true; G.state.taxiTaken = v.parkIdx;
    return true;
  }
  newFare(m) {
    const G = this.G, P = G.player.vehicle.pos;
    const spot = G.deeds.sidewalkSpot(P, 120, 380); if (!spot) return;
    const look = randomLook(Math.random);
    const npc = G.deeds.spawnNPC(look, spot.x, spot.z, 0); npc.mode = 'wave';
    const dests = G.world.landmarks.concat(this.poisBy(p => p.type !== 'property').slice(0, 60)).filter(p => { const d = dist(p, spot); return d > 500 && d < 2600 && G.world.isLand(p.x, p.z); });
    const dest = dests[Math.floor(Math.random() * dests.length)] || { ...G.world.at('souqroad'), name: 'Souq Waqif' };
    m.data.pedNpc = npc; m.data.spot = spot; m.data.dest = dest; m.data.look = look; m.step = 1; m.data.startDamage = G.player.vehicle.damage;
  }

  setupDunes(m) {
    const [cx, cz] = this.G.world.D.dunes; m.data.cps = Array.from({ length: 8 }, (_, k) => { const a = k / 8 * 6.28, r = k % 2 ? 330 : 520; return { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r }; }); m.data.cp = -1; m.data.limit = 190;
  }

  // ---------- per-frame ----------
  update(dt) {
    const G = this.G, P = G.player, S = this.S;
    // hidden gems
    if (G.mode !== 'inside') for (let k = 0; k < G.world.hidden.length; k++) {
      if (S.hidden.includes(k)) continue;
      const h = G.world.hidden[k];
      if (dist(h, P.pos) < 6) { G.eco.hidden(k); G.ui.missionBanner('💎 Hidden Gem Found', h.name + ` (${S.hidden.length}/${G.world.hidden.length})`, true); }
    }
    // passive business milestones
    const m = this.active; this.ring.visible = false;
    if (!m) return;
    m.t += dt;
    const pos = P.vehicle ? P.vehicle.pos : P.pos;
    const veh = P.vehicle && P.state === 'drive';
    switch (m.id) {
      case 'welcome':
        if (m.step === 0) { m.text = 'Greet someone: walk up to a person and press E (As-salamu alaykum)'; if (this.flags.greet) m.step++; }
        else if (m.step === 1) { const sq = G.world.landmarks.find(l => l.id === 'souq'); m.target = sq; m.text = 'Walk to Souq Waqif (follow the yellow marker)'; if (dist(sq, pos) < 70) m.step++; }
        else if (m.step === 2) { const k = this.poiBy(p => p.name === 'Souq Karak Stand'); m.target = k; m.text = 'Buy a karak tea at the Souq Karak Stand'; if (this.flags['buy:karak']) this.complete(300, 15, 'Shared a smile and greeted a stranger'); }
        break;
      case 'firstdrive':
        if (m.step === 0) { const c = G.vehicles.list.find(v => v.recId === S.activeCar); m.target = c ? c.pos : null; m.text = 'Get into your car (walk to it and press F)'; if (veh) m.step++; }
        else if (m.step === 1) { m.target = G.world.at('pearlin'); m.text = 'Drive across the bridge to The Pearl-Qatar'; if (dist(m.target, pos) < 40) m.step++; }
        else if (m.step === 2) { m.target = G.world.at('katroad'); m.text = 'Drive north along the Corniche to Katara Cultural Village'; if (dist(m.target, pos) < 45) this.complete(600); }
        break;
      case 'findwork': { const j = this.poiBy(p => p.type === 'jobs'); m.target = j; m.text = 'Visit the Doha Jobs Center'; if (this.flags['enter:jobs']) this.complete(200); break; }
      case 'home': { const j = this.poiBy(p => p.type === 'realty'); m.target = j; m.text = 'Visit Doha Homes Realty'; if (this.flags['enter:realty']) this.complete(100); break; }
      case 'mosquevisit': {
        let best = null, bd = 1e9; for (const mq of G.world.mosques) { const d = dist(mq, pos); if (d < bd) { bd = d; best = mq; } }
        m.target = best; m.text = 'Go to the nearest mosque, enter and pray'; if (this.flags.prayed) this.complete(0, 10, 'Visited the house of Allah'); break;
      }
      case 'delivery': {
        const d = m.data;
        if (m.step === 0) { m.target = d.pick; m.text = `Pick up the ${d.dish} order at ${d.pick.name}`; if (dist(d.pick, pos) < 9 && (!veh || Math.abs(P.vehicle.speed) < 3)) { d.drop = G.deeds.sidewalkSpot(pos, 350, 1000) || G.deeds.sidewalkSpot(pos, 120, 400); if (!d.drop) break; d.d = dist(d.pick, d.drop); m.step = 1; m.t = 0; d.limit = Math.round(d.d / 7 + 60); G.ui.toast(`🥡 Order collected! Deliver within ${d.limit}s for a tip.`); } }
        else { m.target = d.drop; const left = d.limit - m.t; m.timer = left; m.text = `Deliver the ${d.dish} to the customer`;
          if (dist(d.drop, pos) < 8 && (!veh || Math.abs(P.vehicle.speed) < 3)) { const base = 50 + d.d * 0.12, tip = left > 0 ? Math.round(10 + left * 0.8) : 0; S.stats.deliveries++; G.ui.toast(tip ? `⭐ Delivered on time! Tip: ${fmtQAR(tip)}` : 'Delivered late — no tip this time.'); this.complete(Math.round(base + tip)); } }
        break;
      }
      case 'taxi': {
        const d = m.data;
        const inTaxi = veh && P.vehicle.type === 'taxi';
        if (!inTaxi) { m.text = 'Get back in your taxi (or end the shift from the Missions menu, J)'; m.target = null; break; }
        if (m.step === 0) { this.newFare(m); break; }
        if (m.step === 1) { m.target = d.spot; m.text = 'Pick up the passenger waving at the marker';
          if (dist(d.spot, pos) < 9 && Math.abs(P.vehicle.speed) < 2) {
            G.npcs.remove(d.pedNpc); d.pedNpc = null;
            const c = new Character(d.look); c.update(0.1, { mode: 'sit' }); c.root.position.set(-0.4, P.vehicle.spec.seat[1] - 0.5, -0.9); P.vehicle.body.add(c.root); d.passenger = c;
            G.ui.toast(`🚕 Passenger: "As-salamu alaykum! To ${d.dest.name || 'this address'}, please."`, 4);
            m.step = 2; m.t = 0; d.tripD = dist(d.spot, d.dest);
          } }
        else if (m.step === 2) { m.target = d.dest; m.text = `Drive the passenger to ${d.dest.name || 'the destination'}`;
          if (dist(d.dest, pos) < 14 && Math.abs(P.vehicle.speed) < 2) {
            const dmg = P.vehicle.damage - d.startDamage;
            const fare = Math.round(18 + d.tripD * 0.45), tip = dmg < 3 ? Math.round(fare * 0.25) : 0;
            P.vehicle.body.remove(d.passenger.root); d.passenger = null;
            G.eco.earn(fare + tip, 'Taxi fare', false, 'fare'); S.stats.fares++; G.quests?.emit('fare'); d.fares++; d.earned += fare + tip;
            G.ui.toast(dmg < 3 ? `⭐⭐⭐⭐⭐ "Shukran! Very smooth ride." Fare ${fmtQAR(fare)} + tip ${fmtQAR(tip)}` : `⭐⭐ "Please drive more carefully…" Fare ${fmtQAR(fare)}`, 5);
            m.step = 0;
          } }
        break;
      }
      case 'dunes': {
        const d = m.data;
        if (d.cp < 0) { m.target = d.cps[0]; m.text = 'Drive to the first checkpoint in the desert (vehicle required)'; if (veh && dist(d.cps[0], pos) < 12) { d.cp = 1; m.t = 0; G.ui.toast('🏁 Go go go!'); } }
        else { const c = d.cps[d.cp]; m.target = c; m.timer = d.limit - m.t; m.text = `Checkpoint ${d.cp}/${d.cps.length - 1}`;
          if (dist(c, pos) < 12) { d.cp++; G.audio.chime(0.4); if (d.cp >= d.cps.length) this.complete(2500); }
          else if (m.timer < 0) this.fail('out of time'); }
        if (this.active && m.target) { this.ring.visible = true; this.ring.position.set(m.target.x, G.world.heightAt(m.target.x, m.target.z) + 5, m.target.z); this.ring.lookAt(pos.x, this.ring.position.y, pos.z); }
        break;
      }
      case 'race': this.updateRace(m, dt, pos, veh); break;
      case 'cleanup': { m.text = `Pick up litter: ${m.data.count}/10 (parks, MIA Park, Katara beach)`; const near = G.world.litter.filter((p, i) => G.deeds.litterMeshes[i] && !G.deeds.litterMeshes[i].userData.picked).sort((a, b) => dist(a, pos) - dist(b, pos))[0]; m.target = near; break; }
      case 'foodbaskets': {
        const d = m.data;
        if (m.step === 0) { const c = this.poiBy(p => p.type === 'charity'); m.target = c; m.text = 'Collect food baskets at Al Khair Charity Center'; if (dist(c, pos) < 6) { m.step = 1; d.n = 0; d.next = G.deeds.sidewalkSpot(pos, 250, 600); G.ui.toast('🧺 3 baskets loaded. Deliver them to the families.'); } }
        else { m.target = d.next; m.text = `Deliver food baskets: ${d.n}/3`; if (d.next && dist(d.next, pos) < 7 && (!veh || Math.abs(P.vehicle.speed) < 3)) { d.n++; G.eco.deed(20, 'Delivered a food basket to a family', 'charity'); if (d.n >= 3) this.complete(0, 60, 'Delivered food baskets to families in need'); else d.next = G.deeds.sidewalkSpot(pos, 200, 500); } }
        break;
      }
      case 'iftar': {
        const d = m.data; const p0 = this.poiBy(p => p.id === 'poi37'), gm = { x: p0.x + Math.sin(p0.rot) * 14, z: p0.z + Math.cos(p0.rot) * 14 };
        if (m.step === 0) { m.target = gm; m.text = 'Go to the iftar tent at the Grand Mosque courtyard'; if (dist(m.target, pos) < 15) { m.step = 1; d.workers = []; for (let k = 0; k < 6; k++) { const n = G.deeds.spawnNPC(randomLook(Math.random, 'casual'), gm.x - 10 + k * 4, gm.z + (k % 2) * 4, 0); n.mode = 'beg'; d.workers.push(n); } d.given = 0; G.ui.toast('🍱 Press E next to each fasting worker to give an iftar box.'); } }
        else { m.text = `Give iftar boxes: ${d.given}/6`; const nx = d.workers.find(w => !w.served); m.target = nx ? nx.pos : null; if (d.given >= 6) this.complete(0, 150, 'Shared iftar with fasting workers'); }
        break;
      }
    }
  }

  interactables() {
    const m = this.active, out = [];
    if (m && m.id === 'iftar' && m.step === 1) for (const w of m.data.workers) if (!w.served) out.push({ x: w.pos.x, z: w.pos.z, r: 2.2, label: 'Give an iftar box', action: () => { w.served = true; w.mode = 'sit'; m.data.given++; this.G.ui.bubble(w, 'Jazak Allahu khayran! Ramadan Kareem!', 3); this.G.eco.deed(10, 'Gave iftar to a fasting worker', 'feeding'); } });
    const G = this.G;
    // race start
    const s0 = G.world.track.length ? this.trackPoint(0, 12) : { x: 1e6, z: 1e6 }, start = { x: s0.x, z: s0.z };
    if (!this.active) out.push({ x: start.x, z: start.z, r: 4, label: 'Enter the Raceway GP (free track car)', action: () => this.start('race') });
    return out;
  }

  // ---------- race ----------
  trackLen() { const t = this.G.world.track; if (!this.tl) { this.tl = [0]; for (let k = 1; k < t.length; k++) this.tl.push(this.tl[k - 1] + dist(t[k], t[k - 1])); } return this.tl[this.tl.length - 1]; }
  // the real Lusail circuit; angle 0..2pi maps to one lap, racing direction = decreasing angle
  trackPoint(a, lane = 0) { const L = this.trackLen(), t = this.G.world.track, d = (((-a / (Math.PI * 2)) % 1) + 1) % 1 * L; let k = 1; while (k < t.length - 1 && this.tl[k] < d) k++; const p = t[k - 1], q = t[k], l = this.tl[k] - this.tl[k - 1] || 1, u = (d - this.tl[k - 1]) / l, fx = (q.x - p.x) / l, fz = (q.z - p.z) / l; return { x: p.x + (q.x - p.x) * u - fz * lane, z: p.z + (q.z - p.z) * u + fx * lane, h: Math.atan2(fx, fz) }; }
  updateRace(m, dt, pos, veh) {
    const G = this.G, P = G.player, d = m.data;
    if (m.step === 0) {
      m.target = this.trackPoint(0); m.text = 'Go to the starting grid at Lusail International Circuit';
      if (dist(m.target, pos) < 40) {
        // provide track car & rivals
        if (P.vehicle) P.exitVehicle(true);
        const car = new Vehicle(G, 'falcon_gt', '#c0262b', { owned: false }); car.missionCar = true;
        const s0 = this.trackPoint(0.012, -2);
        car.place(s0.x, s0.z, s0.h); G.vehicles.add(car); d.car = car;
        P.vehicle = car; P.state = 'drive'; car.parked = false; G.onEnterVehicle(car);
        this.racers = [];
        const cols = ['#1d3557', '#e6a817', '#0f5c4a'];
        for (let k = 0; k < 3; k++) {
          const v = new Vehicle(G, k === 0 ? 'falcon_saqr' : 'falcon_gt', cols[k]); v.ai = { race: true };
          const a = 0.012 + (k + 1) * 0.009, lane = (k % 2 ? 3 : -3);
          const p = this.trackPoint(a, lane); v.place(p.x, p.z, p.h); G.vehicles.add(v);
          this.racers.push({ v, a, lane, speed: 0, laps: 0, top: 40 + k * 3 + Math.random() * 4, prog: -a });
        }
        m.step = 1; m.t = 0; d.laps = 0; d.cp = 0; d.prog = 0; d.lastA = this.angleOf(pos); G.cutscene = true;
      }
      return;
    }
    if (m.step === 1) { // countdown
      const c = 3 - Math.floor(m.t);
      m.text = c > 0 ? `Get ready… ${c}` : 'GO!';
      if (m.t >= 3) { m.step = 2; m.t = 0; G.cutscene = false; G.audio.success(); }
      return;
    }
    // race running: progress measured by angle travelled (track direction = decreasing angle)
    const a = this.angleOf(pos);
    let da = d.lastA - a; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
    d.prog += da; d.lastA = a;
    const myLaps = d.prog / (Math.PI * 2);
    for (const r of this.racers) {
      const curve = Math.abs(Math.cos(r.a * 2));
      const target = r.top * (0.75 + 0.25 * (1 - curve));
      r.speed = damp(r.speed, target, 0.6, dt);
      const R = this.trackLen() / (Math.PI * 2);
      r.a -= r.speed * dt / R; r.prog += r.speed * dt / R;
      const p = this.trackPoint(r.a, r.lane);
      const p2 = this.trackPoint(r.a - 0.004, r.lane);
      r.v.pos.set(p.x, G.world.heightAt(p.x, p.z), p.z); r.v.heading = Math.atan2(p2.x - p.x, p2.z - p.z); r.v.speed = r.speed;
      r.v.spin += r.speed * dt / r.v.spec.wr; for (const w of r.v.wheels) w.mesh.rotation.x = r.v.spin;
      r.v.syncMesh();
    }
    const place = 1 + this.racers.filter(r => r.prog / (Math.PI * 2) > myLaps).length;
    m.text = `Lap ${Math.min(2, Math.floor(Math.max(0, myLaps)) + 1)}/2 · Position ${place}/4`;
    m.timer = m.t;
    const ahead = this.trackPoint(a - 0.12); m.target = ahead;
    if (myLaps >= 2) {
      const prizes = [6000, 3000, 1200, 300];
      G.ui.toast(`🏁 Finished in position ${place}!`, 5);
      const car = d.car;
      this.complete(prizes[place - 1]);
      setTimeout(() => { if (G.player.vehicle === car) G.player.exitVehicle(true); G.vehicles.remove(car); }, 4000);
    }
    if (!veh) this.fail('you left the car');
  }
  angleOf(p) { const L = this.trackLen(), t = this.G.world.track; let b = 1e9, d = 0; for (let k = 1; k < t.length; k++) { const a = t[k - 1], q = t[k], l = this.tl[k] - this.tl[k - 1] || 1, u = clamp(((p.x - a.x) * (q.x - a.x) + (p.z - a.z) * (q.z - a.z)) / (l * l), 0, 1), e = Math.hypot(a.x + (q.x - a.x) * u - p.x, a.z + (q.z - a.z) * u - p.z); if (e < b) { b = e; d = this.tl[k - 1] + l * u; } } let a = -d / L * Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2; return a; }

  // ---------- photography ----------
  takePhoto() {
    const G = this.G, cam = G.camera, S = this.S;
    G.ui.flash('rgba(255,255,255,0.9)'); G.audio.shutter();
    const frustum = new THREE.Frustum(); const m = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(m);
    let got = null;
    for (const l of G.world.landmarks) {
      if (S.photos.includes(l.id)) continue;
      const d = Math.hypot(l.x - cam.position.x, l.z - cam.position.z);
      if (d < 420 && frustum.containsPoint(new THREE.Vector3(l.x, l.y, l.z))) { got = l; break; }
    }
    if (got) {
      G.eco.photo(got);
      G.ui.missionBanner('📸 ' + got.name, `Landmark captured (${S.photos.length}/${G.world.landmarks.length}) · +QAR 300`, true);
    } else G.ui.toast('📷 Nice shot! (Frame an un-photographed landmark within ~400 m to earn rewards.)');
  }

  markers() {
    const m = this.active; if (!m || !m.target) return [];
    return [{ x: m.target.x, z: m.target.z, color: '#ffd34d', beam: true }];
  }
  hud() { const m = this.active; if (!m) return null; return { title: m.title, text: m.text || '', timer: m.timer }; }
}
