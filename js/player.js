// Player controller: on-foot locomotion, jumping, collisions, entering/exiting and driving vehicles
import * as THREE from 'three';
import { Character } from './character.js';
import { clamp, damp, angleDamp, lerp, wrapAngle } from './util.js';
import { WORLD } from './config.js';

const _v = new THREE.Vector3(), _seat = new THREE.Vector3(), _door = new THREE.Vector3();

export class Player {
  constructor(G) {
    this.G = G;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.vy = 0; this.grounded = true; this.speedH = 0;
    this.state = 'foot'; this.vehicle = null; this.t = 0; this.busyMode = 'idle';
    this.char = null; this.rebuild(G.state.look);
    this.lastStepPhase = 0; this.downT = 0; this.carry = false;
  }
  rebuild(look) {
    if (this.char) { this.G.scene.remove(this.char.root); this.char.dispose(); this.held = this.prop = null; }
    this.char = new Character(look, { hi: true });
    this.G.scene.add(this.char.root);
    this.char.root.position.copy(this.pos);
  }
  get S() { return this.G.state; }
  hurt(n) {
    if (this.state === 'down' || this.G.admin?.has('god')) return;
    this.S.health = Math.max(0, this.S.health - n); this.G.input.rumble(220, n / 25, n / 15);
    this.G.ui.flash('rgba(160,0,0,0.35)');
    if (this.S.health <= 0) { this.state = 'down'; this.downT = 0; if (this.vehicle) this.exitVehicle(true); this.G.onWasted(); }
  }
  teleport(x, y, z, yaw = this.yaw) {
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.vy = 0; this.yaw = yaw; this.flying = false;
    this.char.root.position.copy(this.pos); this.char.root.rotation.y = yaw;
    this.G.cam.yaw = yaw; this.G.cam.pivot.set(0, 0, 0);
  }
  groundAt(x, z) { return this.G.mode === 'inside' ? this.G.interiors.floorAt(x, z) : this.G.world.footAt(x, z); }
  colliders() { return this.G.mode === 'inside' ? this.G.interiors.col : this.G.world.col; }

  canUse(v) {
    if (v.owned) return true;
    if (v.missionCar) return true;
    if (v.isTaxiStand) return 'taxi';
    return false;
  }

  tryEnter() {
    const v = this.G.vehicles.nearest(this.pos, 3.2);
    if (!v) return false;
    if (v.remote) {
      const r = v.remote; if (Date.now() - (this._rideAsk || 0) < 4000) return true;
      this._rideAsk = Date.now(); this.G.net.send({ t: 'rideReq', to: r.id }); this.G.ui.toast(`🚗 You asked ${r.name} for a ride. Waiting for them to accept…`); return true;
    }
    const ok = this.canUse(v);
    if (!ok) { this.G.ui.toast('🔒 This vehicle belongs to someone else. Taking it would be stealing — buy your own at Falcon Motors or use your garage (V).'); return true; }
    if (ok === 'taxi') { if (!this.G.missions.startTaxiShift(v)) return true; }
    if (v.ai) return true;
    this.vehicle = v; this.state = 'enter'; this.t = 0;
    this.enterFrom = this.pos.clone();
    this.G.audio.door();
    return true;
  }
  // ride as a passenger in another (real) player's car
  startRide(driverId) {
    const r = this.G.net.players.get(driverId);
    if (!r || !r.vehicle || this.state !== 'foot') { this.G.ui.toast('The car has left.'); return; }
    if (Math.hypot(r.vehicle.pos.x - this.pos.x, r.vehicle.pos.z - this.pos.z) > 12) { this.G.ui.toast('Walk closer to the car, then ask again.'); return; }
    this.state = 'ride'; this.rideId = driverId; this.vehicle = r.vehicle; this.G.audio.door();
    this.G.ui.toast(`🚗 Riding with ${r.name}. Press F to get out.`, 4); this.G.quests?.emit('mp:ride');
  }
  stopRide() {
    const v = this.vehicle; this.state = 'foot'; this.rideId = 0; this.vehicle = null;
    if (v) { v.doorWorld(_door); const c = Math.cos(v.heading), s = Math.sin(v.heading); const x = _door.x - (v.spec.w + 1.5) * c, z = _door.z + (v.spec.w + 1.5) * s; this.pos.set(x, this.G.world.heightAt(x, z), z); this.G.cam.yaw = v.heading; }
    this.G.audio.door();
  }
  exitVehicle(instant = false) {
    const v = this.vehicle; if (!v) return;
    if (instant || v.type === 'moto' || v.type === 'bus') {
      v.doorWorld(_door); this.pos.copy(_door); this.pos.y = this.G.world.heightAt(_door.x, _door.z);
      this.state = 'foot'; this.vehicle = null; this.char.root.visible = true;
      this.G.onExitVehicle(v);
      return;
    }
    this.state = 'exit'; this.t = 0; this.G.audio.door();
  }

  update(dt) {
    const G = this.G, inp = G.input, S = this.S;
    const modal = G.ui.modalOpen;
    this.t += dt;
    const ch = this.char;
    let anim = { speed: 0, mode: 'move', lookYaw: 0, lookPitch: 0 };
    switch (this.state) {
      case 'foot': {
        anim = this.updateFoot(dt, modal);
        // an old save or fast travel can end inside a building: step out to the nearest free place
        this.wallT = (this.wallT || 0) + dt; if (this.wallT > 0.4 && G.mode !== 'inside' && !this.flying) { this.wallT = 0; this.walled = G.world.insideWall(this.pos.x, this.pos.z) ? (this.walled || 0) + 1 : 0; if (this.walled > 1) { this.walled = 0; const q = G.world.standNear(this.pos.x, this.pos.z); if (q) this.teleport(q.x, G.world.footAt(q.x, q.z), q.z); } }
        break;
      }
      case 'enter': {
        const v = this.vehicle; v.doorWorld(_door); v.seatWorld(_seat);
        const walkT = clamp(this.enterFrom.distanceTo(_door) / 3.2, 0.15, 1.2);
        if (this.t < walkT) {
          const k = this.t / walkT;
          this.pos.lerpVectors(this.enterFrom, _door, k);
          this.yaw = angleDamp(this.yaw, Math.atan2(_door.x - this.enterFrom.x, _door.z - this.enterFrom.z), 12, dt);
          anim = { speed: 3, mode: 'move' };
        } else if (this.t < walkT + 0.45) {
          this.yaw = angleDamp(this.yaw, v.heading + Math.PI / 2, 12, dt);
          if (v.doorPivot) v.doorPivot.rotation.y = damp(v.doorPivot.rotation.y, -1.15, 10, dt);
          anim = { speed: 0, mode: 'move' };
        } else if (this.t < walkT + 1.05) {
          const k = (this.t - walkT - 0.45) / 0.6;
          this.pos.lerpVectors(_door, _seat, k * k * (3 - 2 * k));
          this.pos.y = lerp(_door.y, _seat.y - 0.5, k);
          this.yaw = angleDamp(this.yaw, v.heading, 10, dt);
          anim = { speed: 0, mode: k > 0.4 ? (v.type === 'moto' ? 'ride' : 'drive') : 'move', ...(k > 0.4 ? v.sit : {}) };
        } else {
          if (v.doorPivot) v.doorPivot.rotation.y = damp(v.doorPivot.rotation.y, 0, 12, dt);
          if (this.t > walkT + 1.4) { if (v.doorPivot) v.doorPivot.rotation.y = 0; this.state = 'drive'; v.parked = false; this.G.onEnterVehicle(v); }
          v.seatWorld(_seat); this.pos.set(_seat.x, _seat.y - 0.5, _seat.z); this.yaw = v.heading;
          anim = { mode: v.type === 'moto' ? 'ride' : 'drive', ...v.sit };
        }
        break;
      }
      case 'drive': anim = this.updateDrive(dt, modal); break;
      case 'exit': {
        const v = this.vehicle; v.doorWorld(_door); v.seatWorld(_seat);
        v.speed = damp(v.speed, 0, 3, dt); v.drive(dt, { throttle: 0, brake: 1, steer: 0 });
        if (this.t < 0.35) { if (v.doorPivot) v.doorPivot.rotation.y = damp(v.doorPivot.rotation.y, -1.15, 10, dt); this.pos.set(_seat.x, _seat.y - 0.5, _seat.z); this.yaw = v.heading; anim = { mode: 'drive', ...v.sit }; }
        else if (this.t < 0.95) {
          const k = (this.t - 0.35) / 0.6;
          this.pos.lerpVectors(_seat, _door, k); this.pos.y = lerp(_seat.y - 0.5, this.G.world.heightAt(_door.x, _door.z), k);
          this.yaw = angleDamp(this.yaw, v.heading + Math.PI / 2, 8, dt); anim = { mode: k < 0.5 ? 'sit' : 'move', speed: 0 };
        } else {
          if (v.doorPivot) v.doorPivot.rotation.y = damp(v.doorPivot.rotation.y, 0, 12, dt);
          if (this.t > 1.3) { if (v.doorPivot) v.doorPivot.rotation.y = 0; this.state = 'foot'; this.vehicle = null; G.onExitVehicle(v); }
          anim = { mode: 'move', speed: 0 };
        }
        break;
      }
      case 'down': {
        this.downT += dt; anim = { mode: 'down' }; break;
      }
      case 'ride': {
        const v = this.vehicle;
        if (!v || !v.remote || !v.group.parent) { this.stopRide(); break; }
        const st = v.spec.seat, c = Math.cos(v.heading), sn = Math.sin(v.heading), sx = -st[0], moto = v.type === 'moto', sz = st[2] - (moto ? 0.42 : 0); // on a motorbike behind the rider
        this.pos.set(v.pos.x + sx * c + sz * sn, v.pos.y + st[1] - 0.5, v.pos.z - sx * sn + sz * c); this.yaw = v.heading;
        anim = moto ? { mode: 'ride', pillion: true } : { mode: 'drive', drop: v.spec.drop };
        if (!modal && inp.pressed('KeyF') && Math.abs(v.speed) < 9) this.stopRide();
        break;
      }
      case 'busy': case 'pray': case 'sit': {
        anim = { mode: this.busyMode, speed: 0 };
        if (this.state === 'pray' && this.prayPos) { // turn to the Qibla and take a small step if a wall is close
          this.yaw = angleDamp(this.yaw, this.prayYaw, 5, dt); this.pos.x = damp(this.pos.x, this.prayPos.x, 4, dt); this.pos.z = damp(this.pos.z, this.prayPos.z, 4, dt); this.pos.y = damp(this.pos.y, this.groundAt(this.pos.x, this.pos.z), 20, dt);
        }
        break;
      }
    }
    // stamina/health regen
    if (!(this.state === 'foot' && this.sprinting)) S.stamina = Math.min(100, S.stamina + dt * 9);
    if (S.health < 100 && S.health > 0) S.health = Math.min(100, S.health + dt * 0.15);
    ch.root.position.copy(this.pos);
    ch.root.rotation.y = this.yaw;
    if (this.vehicle && (this.state === 'drive')) { ch.root.rotation.z = this.vehicle.roll * (this.vehicle.type === 'moto' ? 1 : 0); }
    else ch.root.rotation.z = 0;
    // head looks toward camera direction while idle on foot
    if (this.state === 'foot') { const rel = wrapAngle(G.cam.yaw - this.yaw); anim.lookYaw = Math.abs(rel) < 1.9 ? clamp(rel, -1, 1) * 0.8 : 0; anim.lookPitch = G.cam.pitch * -0.4; }
    anim.carry = this.carry || !!this.cartOn; if (this.texting) anim.phone = 2;
    this.lastAnim = anim;
    ch.update(dt, anim);
  }

  // only for the admin (js/admin.js): jump to take off, walk forward to fly where you look, come down to land
  fly(dt, modal, ax) {
    const G = this.G, W = G.world, inp = G.input, up = !modal && inp.down('Space');
    if (!this.flying) { if (modal || !inp.pressed('Space')) return false; this.flying = true; this.flyT = 0; this.sprinting = false; G.audio.step(1.3); }
    this.flyT += dt; const cy = G.cam.yaw, look = G.cam.pitch - 0.18, p = Math.abs(look) < 0.1 ? 0 : look, sp = !modal && inp.sprint() ? 75 : 22, f = ax.y * sp, r = ax.x * sp * 0.7, lam = 4;
    this.vel.x = damp(this.vel.x, Math.sin(cy) * Math.cos(p) * f - Math.cos(cy) * r, lam, dt); this.vel.z = damp(this.vel.z, Math.cos(cy) * Math.cos(p) * f + Math.sin(cy) * r, lam, dt);
    this.vy = damp(this.vy, -Math.sin(p) * f + (up ? Math.max(9, sp * 0.4) : 0) - (!modal && inp.down('ControlLeft') ? Math.max(9, sp * 0.4) : 0), lam, dt);
    this.pos.x = clamp(this.pos.x + this.vel.x * dt, WORLD.minX, WORLD.maxX); this.pos.z = clamp(this.pos.z + this.vel.z * dt, WORLD.minZ, WORLD.maxZ); this.pos.y = Math.min(900, this.pos.y + this.vy * dt);
    const land = W.isLand(this.pos.x, this.pos.z), gnd = land ? this.groundAt(this.pos.x, this.pos.z) : 0.8; // over the sea you stay in the air
    if (this.pos.y <= gnd + 0.02) { this.pos.y = gnd; this.vy = 0; if (land && this.flyT > 0.5 && !up) { this.flying = false; this.grounded = true; G.audio.step(1.5); } }
    this.speedH = Math.hypot(this.vel.x, this.vel.z); if (this.speedH > 0.5) this.yaw = angleDamp(this.yaw, Math.atan2(this.vel.x, this.vel.z), 6, dt);
    return true;
  }
  updateFoot(dt, modal) {
    const G = this.G, inp = G.input, S = this.S, A = G.admin, fast = !!A?.has('run');
    const ax = modal ? { x: 0, y: 0 } : inp.axes();
    if (this.flying && !A.has('fly')) { this.flying = false; this.grounded = false; if (!G.world.isLand(this.pos.x, this.pos.z)) { const q = G.world.freeSpot(this.pos.x, this.pos.z); if (G.world.isLand(q.x, q.z)) this.teleport(q.x, G.world.footAt(q.x, q.z), q.z); else this.flying = true; } }
    if ((this.flying || A?.has('fly')) && G.mode !== 'inside' && this.fly(dt, modal, ax)) return { speed: 0, mode: 'move', air: true, accel: 0, turn: 0 };
    const cy = G.cam.yaw;
    const fx = Math.sin(cy), fz = Math.cos(cy), rx = -Math.cos(cy), rz = Math.sin(cy);
    let wx = fx * ax.y + rx * ax.x, wz = fz * ax.y + rz * ax.x;
    const len = Math.hypot(wx, wz); if (len > 1) { wx /= len; wz /= len; }
    const moving = len > 0.1;
    this.sprinting = !modal && inp.sprint() && (fast || S.stamina > 2) && moving;
    const slow = inp.down('AltLeft') || inp.down('ControlLeft');
    const maxSp = (this.sprinting ? (fast ? 27 : 6.9) : slow ? 1.2 : fast ? 5 : 2.5) * (this.carry ? 0.7 : this.cartOn ? 0.85 : 1);
    if (this.sprinting && !fast) S.stamina = Math.max(0, S.stamina - dt * 11);
    const ox = this.pos.x, oz = this.pos.z;
    const lam = moving ? 9 : 12;
    this.vel.x = damp(this.vel.x, wx * maxSp, lam, dt); this.vel.z = damp(this.vel.z, wz * maxSp, lam, dt);
    for (let n = Math.max(1, Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / 0.35)), k = n; k > 0; k--) { this.pos.x += this.vel.x * dt / n; this.pos.z += this.vel.z * dt / n; if (k > 1) this.colliders().resolve(this.pos, 0.32, this.pos.y, 1.8); } // small steps, so that nobody runs through a wall
    // jumping and gravity
    if (!modal && inp.pressed('Space') && this.grounded) { this.vy = fast ? 10 : 4.8; this.grounded = false; G.audio.step(1.3); }
    this.vy -= 15 * dt; this.pos.y += this.vy * dt;
    // collisions
    const col = this.colliders();
    col.resolve(this.pos, 0.32, this.pos.y, 1.8);
    if (G.mode !== 'inside') {
      if (!G.world.isLand(this.pos.x, this.pos.z)) { this.pos.x = ox; this.pos.z = oz; this.vel.x *= -0.2; this.vel.z *= -0.2; }
      this.collideVehicles();
      G.npcs.pushPlayer(this.pos);
    }
    const gnd = this.groundAt(this.pos.x, this.pos.z);
    if (this.pos.y <= gnd + 0.02 || (this.grounded && this.pos.y - gnd < 0.5)) {
      if (!this.grounded && this.vy < -2) G.audio.step(1.5);
      if (this.vy <= 0) { this.pos.y = this.grounded ? damp(this.pos.y, gnd, 25, dt) : gnd; this.vy = 0; this.grounded = true; }
    } else this.grounded = false;
    if (this.pos.y < gnd) this.pos.y = gnd;
    this.speedH = Math.hypot(this.vel.x, this.vel.z);
    if (this.speedH > 0.3) this.yaw = angleDamp(this.yaw, Math.atan2(this.vel.x, this.vel.z), this.sprinting ? 7 : 10, dt);
    // footsteps
    const ph = this.char.phase / Math.PI;
    if (this.grounded && this.speedH > 0.5 && Math.floor(ph) !== Math.floor(this.lastStepPhase)) G.audio.step(this.speedH / 5);
    this.lastStepPhase = ph;
    // interactions
    if (!modal && inp.pressed('KeyF') && G.mode !== 'inside') { this.tryEnter(); }
    const turn = 0;
    return { speed: Math.min(this.speedH, 10), mode: this.gesture ? this.gesture.mode : 'move', air: !this.grounded, accel: 0, turn };
  }

  collideVehicles() {
    for (const v of this.G.vehicles.list) {
      const dx = this.pos.x - v.pos.x, dz = this.pos.z - v.pos.z;
      if (Math.abs(dx) > 8 || Math.abs(dz) > 8) continue;
      // transform into car space
      const c = Math.cos(v.heading), s = Math.sin(v.heading);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      const hw = v.spec.w / 2 + 0.3, hl = v.spec.len / 2 + 0.3;
      if (Math.abs(lx) < hw && Math.abs(lz) < hl && this.pos.y < v.pos.y + v.spec.h) {
        const px = hw - Math.abs(lx), pz = hl - Math.abs(lz);
        let nlx = lx, nlz = lz;
        if (px < pz) nlx = Math.sign(lx) * hw; else nlz = Math.sign(lz) * hl;
        this.pos.x = v.pos.x + nlx * c + nlz * s; this.pos.z = v.pos.z - nlx * s + nlz * c;
        if (Math.abs(v.speed) > 6 && !this.G.admin?.has('god')) {
          this.hurt(Math.abs(v.speed) * 1.5);
          if (this.state !== 'down') { this.state = 'busy'; this.busyMode = 'down'; setTimeout(() => { if (this.state === 'busy') this.state = 'foot'; }, 1600); }
          if (v.ai) v.ai.stunned = 3;
        }
      }
    }
  }

  updateDrive(dt, modal) {
    const G = this.G, inp = G.input, v = this.vehicle;
    const ax = modal ? { x: 0, y: 0 } : inp.axes(true), tr = inp.throttle();
    let throttle = Math.max(0, ax.y) + tr.t, brake = Math.max(0, -ax.y) + tr.b;
    // keys turn the wheel step by step (a quick tap is a small correction), sticks and touch steer directly
    const kx = modal ? 0 : inp.keyX(), ks = this.kSteer || 0, back = !kx || Math.sign(kx) !== Math.sign(ks); let k2 = ks + clamp(kx - ks, -(back ? 7 : 3.5) * dt, (back ? 7 : 3.5) * dt); if (kx && !back && Math.abs(k2) < 0.42) k2 = 0.42 * kx; this.kSteer = k2; // a press turns at once, holding turns more
    const ctl = { throttle: clamp(throttle, 0, 1), brake: clamp(brake, 0, 1), steer: -clamp(ax.x - kx + this.kSteer, -1, 1), handbrake: !modal && inp.down('Space') };
    if (G.cutscene) { ctl.throttle = 0; ctl.brake = 1; }
    v.drive(dt, ctl);
    if (!modal) {
      if (inp.pressed('KeyH')) G.audio.horn(v.pos, 1);
      if (inp.pressed('KeyQ')) v.signal = v.signal === 1 ? 0 : 1; if (inp.pressed('KeyR')) v.signal = v.signal === -1 ? 0 : -1; if (inp.pressed('KeyX')) { v.hazard = !v.hazard; }
      if (v.signal && Math.abs(v.steer) > 0.2) v._sg = 1; else if (v._sg && Math.abs(v.steer) < 0.05) { v.signal = 0; v._sg = 0; }
      if (inp.pressed('KeyL')) { v.lights = !v.lights; G.ui.toast(v.lights ? '💡 Headlights on' : 'Headlights off'); }
      if (inp.pressed('KeyF') && Math.abs(v.speed) < 9) this.exitVehicle();
    }
    v.seatWorld(_seat);
    this.pos.set(_seat.x, _seat.y - 0.5 + v.yv, _seat.z);
    this.yaw = v.heading;
    return { mode: v.type === 'moto' ? 'ride' : 'drive', steer: v.steer * 1.5, ...v.sit };
  }
}
