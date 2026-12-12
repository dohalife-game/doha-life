// Good-deed opportunities in the open world: people in need, elderly, breakdowns, lost wallets, litter, groceries
import * as THREE from 'three';
import { Pedestrian } from './npcs.js';
import { randomLook } from './character.js';
import { Vehicle, PAINTS, sharedMats } from './vehicles.js';
import { CURB } from './config.js';
import { FOOD } from './economy.js';
import { fmtQAR, clamp, damp, angleDamp } from './util.js';

const NAMES_M = ['Abdullah', 'Khalid', 'Mohammed', 'Hamad', 'Yousef', 'Ali', 'Saeed', 'Rashid', 'Omar', 'Faisal', 'Ibrahim', 'Ahmed'];
const NAMES_F = ['Maryam', 'Fatima', 'Aisha', 'Noora', 'Hessa', 'Latifa', 'Sara', 'Moza'];
const pickN = a => a[Math.floor(Math.random() * a.length)];

export class Deeds {
  constructor(G) {
    this.G = G; this.list = []; this.timer = 25; this.uid = 0; this.greetCount = 0; this.greetDay = 0;
    this.group = new THREE.Group(); G.scene.add(this.group);
    this.litterMeshes = [];
  }

  buildLitter() {
    const G = this.G, W = G.world;
    const geos = [new THREE.CylinderGeometry(0.035, 0.035, 0.12, 8), new THREE.BoxGeometry(0.18, 0.02, 0.12), new THREE.CylinderGeometry(0.04, 0.03, 0.22, 8)];
    const mats = [new THREE.MeshStandardMaterial({ color: 0xc23b22, metalness: 0.7, roughness: 0.3 }), new THREE.MeshStandardMaterial({ color: 0xe8e2d2 }), new THREE.MeshStandardMaterial({ color: 0x6fb2d8, transparent: true, opacity: 0.8, roughness: 0.1 })];
    W.litter.forEach((p, i) => {
      const k = i % 3; const m = new THREE.Mesh(geos[k], mats[k]);
      m.position.set(p.x, CURB + 0.06, p.z); m.rotation.set(Math.PI / 2, i, 0);
      m.userData = { idx: i, picked: false };
      this.group.add(m); this.litterMeshes.push(m);
    });
  }
  resetLitter() { for (const m of this.litterMeshes) { m.visible = true; m.userData.picked = false; } }

  spawnNPC(look, x, z, yaw = 0) {
    const n = new Pedestrian(this.G, look);
    n.special = true; n.state = 'special'; n.pos.set(x, this.G.world.heightAt(x, z), z); n.yaw = yaw;
    n.root.position.copy(n.pos);
    return this.G.npcs.add(n);
  }

  // a free place on a pavement near a point: {x, z, nx, nz (away from the road), w (road width), rx, rz (road centre)}
  sidewalkSpot(near, minD = 40, maxD = 120) {
    const W = this.G.world; for (let k = 0; k < 60; k++) {
      const a = Math.random() * Math.PI * 2, r = minD + Math.random() * (maxD - minD), q = W.nearestRoad(near.x + Math.cos(a) * r, near.z + Math.sin(a) * r, 5, 90); if (!q || q.e.c < 2) continue;
      const s = Math.random() < 0.5 ? 1 : -1, nx = -Math.cos(q.h) * s, nz = Math.sin(q.h) * s, o = q.w / 2 + 1.5, x = q.x + nx * o, z = q.z + nz * o, t = { x, z }; W.col.resolve(t, 0.45, 0.1, 1.7); if (Math.hypot(t.x - x, t.z - z) > 0.05 || W.isRoad(x, z) || !W.isLand(x, z) || Math.hypot(x - near.x, z - near.z) < minD * 0.5) continue; return { x, z, nx, nz, w: q.w, rx: q.x, rz: q.z };
    } return null;
  }

  spawnOpportunity(forceType) {
    const G = this.G, P = G.player.pos;
    if (G.mode === 'inside') return null;
    const types = ['poor', 'elder', 'breakdown', 'hungry', 'wallet', 'groceries'];
    const type = forceType || types[Math.floor(Math.random() * types.length)];
    const existing = this.list.find(d => d.type === type); if (existing) return forceType ? existing : null;
    const spot = forceType ? this.sidewalkSpot(P, 30, 100) || this.sidewalkSpot(P, 100, 300) || this.sidewalkSpot(P, 300, 800) : this.sidewalkSpot(P, 45, 140); if (!spot) return null;
    const id = ++this.uid;
    const d = { id, type, x: spot.x, z: spot.z, state: 'open', t: 0 };
    const yawToRoad = Math.atan2(-spot.nx, -spot.nz);
    if (type === 'poor') {
      const look = randomLook(Math.random, Math.random() < 0.5 ? 'casual' : 'thobe'); look.cloth = '#8a7f6e'; look.age = 'elder';
      d.npc = this.spawnNPC(look, spot.x, spot.z, yawToRoad); d.npc.mode = 'beg';
      d.title = 'Person in need'; d.desc = 'Someone is struggling to afford food today.';
    } else if (type === 'elder') {
      const look = randomLook(Math.random, Math.random() < 0.5 ? 'thobe' : 'abaya'); look.age = 'elder'; look.beard = !look.female;
      d.npc = this.spawnNPC(look, spot.x, spot.z, yawToRoad); d.npc.mode = 'move';
      d.tx = spot.x - spot.nx * (spot.w + 3.4); d.tz = spot.z - spot.nz * (spot.w + 3.4);
      d.name = look.female ? pickN(NAMES_F) : pickN(NAMES_M);
      d.title = 'Elderly person needs help crossing'; d.desc = `${d.name} would like help crossing the busy road.`;
    } else if (type === 'breakdown') {
      const ko = spot.w / 2 - 1.3, cx = spot.rx + spot.nx * ko, cz = spot.rz + spot.nz * ko;
      if (!G.world.isRoad(cx, cz)) return null;
      const heading = Math.atan2(spot.nz, -spot.nx);
      const v = new Vehicle(G, ['oryx_sedra', 'dhow_majlis', 'sidra_hauler', 'lusail_grand'][Math.floor(Math.random() * 4)], PAINTS[Math.floor(Math.random() * PAINTS.length)], { parked: true });
      v.place(cx, cz, heading); v.hazard = true; G.vehicles.add(v);
      for (const s of [-1, 1]) for (const e of [-1, 1]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.05), sharedMats.hazard); h.position.set(s * (v.spec.w / 2 - 0.08), 0.75, e * (v.spec.len / 2 + 0.03)); v.body.add(h); }
      d.vehicle = v;
      const look = randomLook(Math.random, 'thobe');
      d.npc = this.spawnNPC(look, spot.x, spot.z, yawToRoad); d.npc.mode = 'talk';
      d.name = pickN(NAMES_M);
      d.title = 'Broken-down car'; d.desc = `${d.name}'s car has a flat tyre and he has no jack.`;
    } else if (type === 'hungry') {
      const look = randomLook(Math.random, 'casual'); look.cloth = '#1f4e8c'; look.pants = '#1f4e8c'; look.head = 'cap';
      d.npc = this.spawnNPC(look, spot.x, spot.z, yawToRoad); d.npc.mode = 'beg';
      d.title = 'Hungry worker'; d.desc = 'A construction worker finished a long shift and has not eaten.';
    } else if (type === 'wallet') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.12), new THREE.MeshStandardMaterial({ color: 0x5a3418, roughness: 0.6, emissive: 0x332200, emissiveIntensity: 0.4 }));
      m.position.set(spot.x, CURB + 0.03, spot.z); m.rotation.y = Math.random() * 3; this.group.add(m); d.obj = m;
      d.name = Math.random() < 0.5 ? pickN(NAMES_M) : pickN(NAMES_F);
      d.title = 'Lost wallet'; d.desc = 'Someone dropped their wallet on the pavement.';
    } else if (type === 'groceries') {
      const look = randomLook(Math.random, Math.random() < 0.6 ? 'abaya' : 'thobe'); look.age = 'elder';
      d.npc = this.spawnNPC(look, spot.x, spot.z, yawToRoad); d.npc.mode = 'carry';
      const home = this.sidewalkSpot({ x: spot.x, z: spot.z }, 40, 90);
      if (!home) { this.G.npcs.remove(d.npc); return null; }
      d.tx = home.x; d.tz = home.z; d.name = look.female ? pickN(NAMES_F) : pickN(NAMES_M);
      d.title = 'Neighbour with heavy shopping'; d.desc = `${d.name} is struggling to carry shopping bags home.`;
      d.bags = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.25), new THREE.MeshStandardMaterial({ color: 0xe8e0cc }));
      d.npc.char.B.elR.add(d.bags); d.bags.position.set(0, -0.4, 0.15);
    }
    this.list.push(d);
    G.ui.toast(`💚 Good deed nearby: ${d.title}. Check the minimap (green ♥).`, 5);
    return d;
  }

  close(d, keepNpc = false) {
    d.state = 'closed';
    if (d.npc && !keepNpc) setTimeout(() => this.G.npcs.remove(d.npc), 6000);
    if (d.vehicle) setTimeout(() => { if (this.G.player.vehicle !== d.vehicle) this.G.vehicles.remove(d.vehicle); }, 9000);
    if (d.obj) this.group.remove(d.obj);
    if (d.owner) setTimeout(() => this.G.npcs.remove(d.owner), 6000);
    this.list = this.list.filter(o => o !== d);
  }

  // interactables near the player
  interactables() {
    const G = this.G, out = [];
    const P = G.player;
    for (const d of this.list) {
      if (d.type === 'poor' && d.npc) out.push({ x: d.npc.pos.x, z: d.npc.pos.z, r: 2.2, label: 'Give charity (sadaqah)', action: () => this.charityMenu(d) });
      if (d.type === 'hungry' && d.npc) out.push({ x: d.npc.pos.x, z: d.npc.pos.z, r: 2.2, label: 'Offer food', action: () => this.feed(d) });
      if (d.type === 'elder' && d.npc && d.state === 'open') out.push({ x: d.npc.pos.x, z: d.npc.pos.z, r: 2.2, label: `Offer to help ${d.name} cross`, action: () => { d.state = 'escort'; G.ui.bubble(d.npc, 'Jazak Allahu khayran, my son. Walk with me slowly.', 3); G.ui.toast('🧓 Walk to the green marker across the road — they will follow you.'); } });
      if (d.type === 'breakdown' && d.npc && d.state === 'open') out.push({ x: d.npc.pos.x, z: d.npc.pos.z, r: 2.6, label: `Help ${d.name} change the tyre (hold E)`, hold: 3, onHold: (k) => { P.state = 'busy'; P.busyMode = 'help'; }, action: () => this.fixCar(d), cancel: () => { if (P.state === 'busy') P.state = 'foot'; } });
      if (d.type === 'wallet' && d.state === 'open' && d.obj) out.push({ x: d.obj.position.x, z: d.obj.position.z, r: 1.6, label: 'Pick up the wallet', action: () => this.pickWallet(d) });
      if (d.type === 'wallet' && d.state === 'return' && d.owner) out.push({ x: d.owner.pos.x, z: d.owner.pos.z, r: 2.2, label: `Return the wallet to ${d.name}`, action: () => this.returnWallet(d) });
      if (d.type === 'groceries' && d.state === 'open' && d.npc) out.push({ x: d.npc.pos.x, z: d.npc.pos.z, r: 2.2, label: `Carry ${d.name}'s shopping`, action: () => { d.state = 'carry'; P.carry = true; d.npc.char.B.elR.remove(d.bags); d.bags.position.set(0, 1.0, 0.35); P.char.root.add(d.bags); d.npc.mode = 'move'; G.ui.toast('🛍 Walk to the green marker — the house entrance.'); } });
    }
    for (const m of this.litterMeshes) {
      if (m.userData.picked || !m.visible) continue;
      out.push({ x: m.position.x, z: m.position.z, r: 1.4, label: 'Pick up litter', action: () => this.pickLitter(m) });
    }
    return out;
  }

  charityMenu(d) {
    const G = this.G;
    const opts = [[10, 8], [50, 25], [100, 45], [500, 120]];
    G.ui.menu({
      title: '🤲 Sadaqah (charity)', subtitle: d.desc + ' Give what you can — every bit helps.',
      items: opts.map(([amt, h]) => ({ label: `Give ${fmtQAR(amt)}`, sub: `+${h} Hasanat`, action: () => {
        if (!G.eco.donate(amt, 'Charity', h, `Gave ${fmtQAR(amt)} in charity to a person in need`, 'charity')) return;
        G.ui.bubble(d.npc, 'Barak Allahu feek! May Allah reward you.', 3.5);
        d.npc.mode = 'move'; d.npc.state = 'special';
        G.ui.closeAll(); this.close(d);
      } })).concat([{ label: 'Share some kind words', sub: '+2 Hasanat', action: () => { G.eco.deed(2, 'Spoke kindly to someone in need', 'kindness'); G.ui.bubble(d.npc, 'Thank you for your kindness.', 3); G.ui.closeAll(); } }]),
    });
  }

  feed(d) {
    const G = this.G, inv = G.state.inventory;
    const id = Object.keys(inv).find(k => FOOD[k] && inv[k] > 0);
    if (!id) { G.ui.toast('🍽 You have no food with you. Buy some at a grocery, café or restaurant, then come back.'); return; }
    inv[id]--; if (!inv[id]) delete inv[id];
    G.eco.deed(35, `Fed a hungry worker (${FOOD[id].name})`, 'feeding');
    G.ui.bubble(d.npc, 'Shukran, ya akhi! Alhamdulillah, I was so hungry.', 3.5);
    d.npc.mode = 'sit'; this.close(d);
  }

  fixCar(d) {
    const G = this.G, P = G.player;
    if (P.state === 'busy') P.state = 'foot';
    d.state = 'fixed'; d.vehicle.hazard = false;
    G.ui.bubble(d.npc, 'Masha\'Allah, thank you brother! Please, take this for your trouble.', 3.5);
    G.ui.menu({
      title: '🔧 Tyre fixed!', subtitle: `${d.name} offers you QAR 150 as thanks.`,
      items: [
        { label: 'Politely decline — "It was for the sake of Allah"', sub: '+70 Hasanat', action: () => { G.eco.deed(70, 'Helped a stranded driver and declined payment', 'helping'); G.ui.closeAll(); this.close(d); } },
        { label: 'Accept the gift', sub: '+QAR 150 · +40 Hasanat', action: () => { G.eco.earn(150, 'Gift from a driver', false, 'gift'); G.eco.deed(40, 'Helped a stranded driver change a tyre', 'helping'); G.ui.closeAll(); this.close(d); } },
      ],
    });
  }

  pickWallet(d) {
    const G = this.G;
    d.state = 'return'; this.group.remove(d.obj); d.obj = null;
    const spot = this.sidewalkSpot(G.player.pos, 60, 160) || { x: G.player.pos.x + 30, z: G.player.pos.z };
    const look = randomLook(Math.random, NAMES_F.includes(d.name) ? 'abaya' : 'thobe');
    d.owner = this.spawnNPC(look, spot.x, spot.z, 0); d.owner.mode = 'idle';
    d.x = spot.x; d.z = spot.z;
    G.ui.toast(`👛 The ID card says "${d.name}". Their address leads nearby — follow the green marker to return it.`, 6);
  }
  returnWallet(d) {
    const G = this.G;
    G.ui.bubble(d.owner, 'My wallet! Wallahi, I was so worried. May Allah bless you!', 4);
    d.owner.mode = 'wave';
    G.eco.deed(60, `Returned a lost wallet to ${d.name}`, 'honesty');
    this.close(d);
  }
  pickLitter(m) {
    const G = this.G;
    m.userData.picked = true; m.visible = false;
    G.eco.deed(2, 'Removed litter from a public place', 'cleaning');
    G.missions.onEvent('litter');
  }

  update(dt) {
    const G = this.G, P = G.player;
    if (G.mode === 'inside') return;
    this.timer -= dt;
    if (this.timer <= 0) { this.timer = 50 + Math.random() * 60; if (this.list.length < 2) this.spawnOpportunity(); }
    for (const d of [...this.list]) {
      d.t += dt;
      const ref = d.npc || d.obj;
      const rp = d.npc ? d.npc.pos : d.obj ? d.obj.position : { x: d.x, z: d.z };
      if (d.state === 'open' && Math.hypot(rp.x - P.pos.x, rp.z - P.pos.z) > 320) { if (d.npc) G.npcs.remove(d.npc); this.close(d); continue; }
      if (d.npc && d.state === 'open') d.npc.lookYaw = 0;
      if (d.type === 'elder' && d.state === 'escort') {
        const n = d.npc; const dx = P.pos.x - n.pos.x, dz = P.pos.z - n.pos.z, dd = Math.hypot(dx, dz);
        if (dd > 1.6 && dd < 10) { const sp = 0.9; n.pos.x += dx / dd * sp * dt; n.pos.z += dz / dd * sp * dt; n.speed = sp; n.yaw = angleDamp(n.yaw, Math.atan2(dx, dz), 6, dt); } else n.speed = damp(n.speed, 0, 5, dt);
        n.mode = 'move';
        if (Math.hypot(n.pos.x - d.tx, n.pos.z - d.tz) < 3) {
          G.ui.bubble(n, 'Jazak Allahu khayran! May Allah make your path easy.', 4);
          G.eco.deed(40, `Helped ${d.name} cross the road safely`, 'elderly'); n.speed = 0; this.close(d);
        }
      }
      if (d.type === 'groceries' && d.state === 'carry') {
        const n = d.npc; const dx = P.pos.x - n.pos.x, dz = P.pos.z - n.pos.z, dd = Math.hypot(dx, dz);
        if (dd > 2 && dd < 14) { n.pos.x += dx / dd * 1.1 * dt; n.pos.z += dz / dd * 1.1 * dt; n.speed = 1.1; n.yaw = Math.atan2(dx, dz); } else n.speed = 0;
        if (Math.hypot(P.pos.x - d.tx, P.pos.z - d.tz) < 3) {
          P.carry = false; P.char.root.remove(d.bags);
          G.ui.bubble(n, 'Jazak Allahu khayran! You are a good neighbour.', 4);
          G.eco.deed(30, `Carried ${d.name}'s shopping home`, 'neighbours'); this.close(d);
        }
      }
      if (d.obj) d.obj.rotation.y += dt;
      void ref;
    }
  }

  markers() {
    const out = [];
    for (const d of this.list) {
      if (d.type === 'elder' && d.state === 'escort') out.push({ x: d.tx, z: d.tz, color: '#3ddc84', beam: true });
      else if (d.type === 'groceries' && d.state === 'carry') out.push({ x: d.tx, z: d.tz, color: '#3ddc84', beam: true });
      else if (d.type === 'wallet' && d.state === 'return' && d.owner) out.push({ x: d.owner.pos.x, z: d.owner.pos.z, color: '#3ddc84', beam: true });
      else { const p = d.npc ? d.npc.pos : d.obj ? d.obj.position : null; if (p) out.push({ x: p.x, z: p.z, color: '#3ddc84', heart: true }); }
    }
    return out;
  }
}
