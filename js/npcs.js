// Pedestrians: sidewalk walkers, street crossing at lights, plaza wanderers, talking groups, reactions
import * as THREE from 'three';
import { Character, randomLook } from './character.js';
import { CURB } from './config.js';
import { along } from './traffic.js';
import { damp, angleDamp } from './util.js';

const GREET_REPLIES = ['Wa alaykum as-salam! 😊', 'Wa alaykum as-salam wa rahmatullah', 'Ahlan wa sahlan!', 'Wa alaykum as-salam, ya akhi', 'Peace be upon you too!', 'Marhaba! How are you?'];
const BUMP = ['Ya akhi, careful!', 'Hey! Watch where you\'re going!', 'Shwaya shwaya! (slowly)', 'Excuse me!'];
const CHATTER = ['Did you try the new karak place?', 'Masha\'Allah, beautiful weather today.', 'See you at Maghrib prayer.', 'The traffic on the Corniche is crazy.', 'Ramadan is coming soon, in sha\'Allah.', 'Let\'s go to the Souq tonight.'];

export class Pedestrian {
  constructor(G, look, kind = 'walker') {
    this.G = G; this.kind = kind;
    this.char = new Character(look);
    this.root = this.char.root;
    this.pos = new THREE.Vector3(); this.yaw = 0; this.speed = 0; this.want = 1.2 + Math.random() * 0.4;
    this.state = 'walk'; this.t = 0; this.mode = 'move'; this.timer = 0;
    this.ring = null; this.p = 0; this.dir = 1; this.target = null;
    if (look.age === 'elder') this.want = 0.8;
  }
}

export class NPCManager {
  constructor(G) {
    this.G = G; this.list = []; this.group = new THREE.Group(); G.scene.add(this.group);
    this.rng = Math.random; this.target = 34; this.spawnT = 0;
  }
  setCount(n) { this.target = n; }

  add(ped) { this.list.push(ped); this.group.add(ped.root); return ped; }
  remove(ped) { const i = this.list.indexOf(ped); if (i >= 0) this.list.splice(i, 1); this.group.remove(ped.root); ped.char.dispose(); }

  spawn(around) {
    const G = this.G, W = G.world;
    const look = randomLook(Math.random);
    const ped = new Pedestrian(G, look);
    // plaza wanderer?
    const spots = W.plazaSpots.filter(s => { const d = Math.hypot(s.x - around.x, s.z - around.z); return d > 30 && d < 150; });
    if (spots.length && Math.random() < 0.3) {
      const s = spots[Math.floor(Math.random() * spots.length)];
      ped.home = s; ped.state = 'wander';
      ped.pos.set(s.x + (Math.random() - 0.5) * 10, CURB, s.z + (Math.random() - 0.5) * 10);
      if (Math.random() < 0.35) { // talking pair
        const p2 = new Pedestrian(G, randomLook(Math.random));
        p2.pos.set(ped.pos.x + 1.3, CURB, ped.pos.z); p2.state = 'talk'; ped.state = 'talk';
        p2.timer = ped.timer = 15 + Math.random() * 30; p2.home = s;
        p2.yaw = -Math.PI / 2; ped.yaw = Math.PI / 2;
        this.add(p2); p2.root.position.copy(p2.pos);
      }
      return this.add(ped);
    }
    const edges = this.edgePool(around); for (let k = 0; k < 12 && edges.length; k++) {
      const e = edges[Math.floor(Math.random() * edges.length)], r = { e, dir: Math.random() < 0.5 ? 1 : -1, side: Math.random() < 0.5 ? 1 : -1, s: Math.random() * e.len }, g = this.walkPoint(r, ped), d = Math.hypot(g.x - around.x, g.z - around.z);
      if (d < 26 || d > 150 || !W.isLand(g.x, g.z)) continue; ped.ring = r; ped.lateral = (Math.random() - 0.5) * 0.9; ped.pos.set(g.x, CURB, g.z); ped.root.position.copy(ped.pos); return this.add(ped);
    }
    ped.char.dispose();
  }
  edgePool(P) { const t = this.G.clock.total; if (!this.pool || t - this.poolT > 3) { this.poolT = t; this.pool = []; for (const e of this.G.world.edges) if (e.c > 2 && e.c < 6 && e.len > 14 && Math.hypot(e.p[0].x - P.x, e.p[0].z - P.z) < 190) this.pool.push(e); } return this.pool; }
  walkPoint(r, n) { const q = along(r.e, r.dir, r.s), o = r.side * (r.e.w / 2 + (r.e.c === 5 ? 1 : 1.6) + (n.lateral || 0) * 0.5); return { x: q.x - q.fz * o, z: q.z + q.fx * o, fx: q.fx, fz: q.fz }; }

  near(p, r) { return this.list.filter(n => Math.abs(n.pos.x - p.x) < r && Math.abs(n.pos.z - p.z) < r && n.state !== 'gone'); }

  pushPlayer(pp) {
    for (const n of this.list) {
      const dx = pp.x - n.pos.x, dz = pp.z - n.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.6 && d > 1e-4) {
        pp.x = n.pos.x + dx / d * 0.6; pp.z = n.pos.z + dz / d * 0.6;
        if (this.G.player.speedH > 5 && !n.bumped) { n.bumped = 3; this.G.ui.bubble(n, BUMP[Math.floor(Math.random() * BUMP.length)], 2.5); n.state = n.state === 'special' ? n.state : 'react'; n.timer = 1.5; }
      }
    }
  }
  onCarBump(other) { if (other && other.ai) { other.ai.stunned = 2.5; this.G.audio.horn(other.pos, 0.6); } }

  greet(n) {
    this.G.ui.bubble(n, GREET_REPLIES[Math.floor(Math.random() * GREET_REPLIES.length)], 3);
    n.prevState = n.state === 'react' ? 'walk' : n.state; n.state = 'react'; n.timer = 2.5; n.mode = 'wave';
    n.yaw = Math.atan2(this.G.player.pos.x - n.pos.x, this.G.player.pos.z - n.pos.z);
  }

  update(dt) {
    const G = this.G;
    if (G.mode === 'inside') { this.group.visible = false; return; }
    this.group.visible = true;
    const P = G.player.vehicle ? G.player.vehicle.pos : G.player.pos;
    const tsec = G.clock.total;
    // population
    const want = Math.round(this.target * (G.env.sand > 0.5 || G.env.rain > 0.5 ? 0.4 : 1) * (G.env.night > 0.8 ? 0.7 : 1));
    this.spawnT += dt;
    const normal = this.list.filter(n => !n.special).length;
    if (normal < want && this.spawnT > 0.15) { this.spawnT = 0; this.spawn(P); }
    const cam = G.camera.position;
    for (let k = this.list.length - 1; k >= 0; k--) {
      const n = this.list[k];
      const dP = Math.hypot(n.pos.x - P.x, n.pos.z - P.z);
      if (!n.special && (dP > 190 || n.state === 'gone')) { this.remove(n); continue; }
      n.t += dt; if (n.bumped) n.bumped = Math.max(0, n.bumped - dt);
      if (!n.special) this.think(n, dt, tsec);
      // danger from fast player vehicle
      const pv = G.player.vehicle;
      if (pv && Math.abs(pv.speed) > 8 && n.state !== 'down') {
        const dx = n.pos.x - pv.pos.x, dz = n.pos.z - pv.pos.z, d = Math.hypot(dx, dz);
        const f = pv.forward, ahead = dx * f.x + dz * f.z;
        if (d < 2.2 && ahead > -2) {
          n.prevState = 'walk'; n.state = 'down'; n.timer = 4; G.onPedestrianHit(n, Math.abs(pv.speed));
        } else if (d < 9 && ahead > 0 && n.state !== 'flee' && !n.special) {
          n.state = 'flee'; n.timer = 0.8; const lat = dx * -f.z + dz * f.x; n.fleeDir = { x: -f.z * Math.sign(lat || 1), z: f.x * Math.sign(lat || 1) };
          if (Math.random() < 0.5) G.ui.bubble(n, 'Whoa!', 1.2);
        }
      }
      // collisions
      if (n.state !== 'down') { G.world.col.resolve(n.pos, 0.3, n.pos.y, 1.7); }
      n.pos.y = G.world.heightAt(n.pos.x, n.pos.z);
      n.root.position.copy(n.pos); n.root.rotation.y = n.yaw;
      const dc = Math.hypot(n.pos.x - cam.x, n.pos.z - cam.z);
      n.root.visible = dc < 170;
      if (!n.root.visible) continue;
      const shadow = dc < 35; if (n._sh !== shadow) { n.char.setShadow(shadow); n._sh = shadow; }
      if (dc > 70) { n.skip = (n.skip || 0) + dt; if (n.skip < 0.1) continue; }
      const adt = dc > 70 ? n.skip : dt; n.skip = 0;
      n.char.update(adt, { speed: n.speed, mode: n.mode, phone: n.phone, deform: dc < 45, lookYaw: n.lookYaw || 0, carry: n.carry });
    }
  }

  think(n, dt, tsec) {
    const G = this.G;
    switch (n.state) {
      case 'walk': {
        n.mode = 'move';
        if (!n.ring) { n.state = 'wander'; return; }
        n.speed = damp(n.speed, n.want, 4, dt);
        const r = n.ring; if (!G.world.edges.has(r.e)) { n.state = 'gone'; break; }
        const g = this.walkPoint(r, n), dx = g.x - n.pos.x, dz = g.z - n.pos.z, d = Math.hypot(dx, dz) || 1e-6;
        if (d < 1.1) { r.s += n.speed * dt * 1.15; if (r.s > r.e.len - 1.5) { // turn into another street at the corner
          const id = r.dir > 0 ? r.e.b : r.e.a, node = G.world.nodes.get(id), o = node ? node.es.filter(e => e.c > 2 && e.c < 6 && (e !== r.e || node.es.length < 2)) : []; if (!o.length) { r.dir *= -1; r.side *= -1; r.s = 2; } else { const e = o[Math.floor(Math.random() * o.length)]; n.ring = { e, dir: e.a === id ? 1 : -1, side: Math.random() < 0.75 ? r.side : -r.side, s: Math.min(node.es.length > 2 ? r.e.w / 2 + 2 : 1, e.len / 2) }; } } }
        const st = Math.min(d, n.speed * dt); n.pos.x += dx / d * st; n.pos.z += dz / d * st; if (d > 0.15) n.yaw = angleDamp(n.yaw, d < 1.1 ? Math.atan2(g.fx, g.fz) : Math.atan2(dx, dz), 7, dt);
        // enter a shop occasionally
        if (Math.random() < dt * 0.02) {
          const poi = G.world.pois.find(p => Math.abs(p.x - n.pos.x) < 6 && Math.abs(p.z - n.pos.z) < 6 && p.type !== 'property');
          if (poi) { n.state = 'enter'; n.target = { x: poi.x, z: poi.z }; }
        }
        if (Math.random() < dt * 0.012) { n.state = 'idle'; n.phone = Math.random() < 0.6; n.timer = 4 + Math.random() * 8; }
        break;
      }
      case 'wander': {
        n.mode = 'move';
        if (!n.target || Math.hypot(n.target.x - n.pos.x, n.target.z - n.pos.z) < 0.6) {
          const h = n.home || { x: n.pos.x, z: n.pos.z };
          if (Math.random() < 0.3) { n.state = 'idle'; n.timer = 2 + Math.random() * 6; n.target = null; break; }
          n.target = { x: h.x + (Math.random() - 0.5) * 30, z: h.z + (Math.random() - 0.5) * 30 };
        }
        const dx = n.target.x - n.pos.x, dz = n.target.z - n.pos.z, d = Math.hypot(dx, dz);
        n.speed = damp(n.speed, n.want * 0.85, 3, dt);
        const ox = n.pos.x, oz = n.pos.z;
        n.pos.x += dx / d * n.speed * dt; n.pos.z += dz / d * n.speed * dt;
        n.yaw = angleDamp(n.yaw, Math.atan2(dx, dz), 6, dt);
        if (G.world.isRoad(n.pos.x, n.pos.z)) { n.pos.x = ox; n.pos.z = oz; n.target = null; }
        if (n.t > 4 && Math.random() < dt * 0.3 && n.stuckCheck && Math.hypot(n.pos.x - n.stuckCheck.x, n.pos.z - n.stuckCheck.z) < 0.5) n.target = null;
        if (Math.random() < dt) n.stuckCheck = { x: n.pos.x, z: n.pos.z };
        break;
      }
      case 'idle': case 'talk': {
        n.speed = damp(n.speed, 0, 6, dt);
        n.mode = n.state === 'talk' ? (Math.sin(n.t * 0.7 + n.want * 10) > 0 ? 'talk' : 'move') : 'move';
        if (n.state === 'talk' && Math.random() < dt * 0.04 && Math.hypot(n.pos.x - G.player.pos.x, n.pos.z - G.player.pos.z) < 12) G.ui.bubble(n, CHATTER[Math.floor(Math.random() * CHATTER.length)], 3);
        n.timer -= dt; if (n.timer <= 0) { n.state = n.ring ? 'walk' : 'wander'; }
        break;
      }
      case 'react': {
        n.speed = damp(n.speed, 0, 8, dt); n.timer -= dt;
        if (n.timer < 0.5) n.mode = 'move';
        if (n.timer <= 0) { n.state = n.prevState && n.prevState !== 'react' ? n.prevState : (n.ring ? 'walk' : 'wander'); n.mode = 'move'; }
        break;
      }
      case 'flee': {
        n.mode = 'move'; n.speed = 5; n.timer -= dt;
        n.pos.x += n.fleeDir.x * 5 * dt; n.pos.z += n.fleeDir.z * 5 * dt;
        n.yaw = angleDamp(n.yaw, Math.atan2(n.fleeDir.x, n.fleeDir.z), 10, dt);
        if (n.timer <= 0) n.state = n.ring ? 'walk' : 'wander';
        break;
      }
      case 'down': {
        n.mode = 'down'; n.speed = 0; n.timer -= dt;
        if (n.timer <= 0) { n.state = 'react'; n.timer = 2; n.mode = 'move'; G.ui.bubble(n, 'Alhamdulillah, I\'m okay... please drive carefully!', 3); }
        break;
      }
      case 'enter': {
        n.mode = 'move';
        const dx = n.target.x - n.pos.x, dz = n.target.z - n.pos.z, d = Math.hypot(dx, dz);
        n.speed = damp(n.speed, n.want, 4, dt);
        if (d < 0.6) { n.state = 'gone'; break; }
        n.pos.x += dx / d * n.speed * dt; n.pos.z += dz / d * n.speed * dt; n.yaw = angleDamp(n.yaw, Math.atan2(dx, dz), 8, dt);
        break;
      }
    }
  }


}
