// Third-person over-the-shoulder camera with wall collision, smooth on-foot/vehicle transitions
import * as THREE from 'three';
import { clamp, damp, angleDamp, lerp, wrapAngle } from './util.js';

const _dir = new THREE.Vector3(), _o = new THREE.Vector3();

export class CameraRig {
  constructor(G) {
    this.G = G; this.cam = G.camera;
    this.yaw = Math.PI; this.pitch = 0.18;
    this.dist = 3.6; this.curDist = 3.6; this.zoom = 0;
    this.pivot = new THREE.Vector3(); this.shoulder = 0.7; this.curShoulder = 0.7;
    this.fov = 62; this.shake = 0; this.mode = 'foot';
    this.override = null; // cinematic {pos, look}
  }
  snapBehind(yaw) { this.yaw = yaw; }
  setNear(n) { if (this.cam.near !== n) { this.cam.near = n; this.cam.updateProjectionMatrix(); } }
  setFov(f, dt) { this.cam.fov = damp(this.cam.fov, f, 6, dt); this.cam.updateProjectionMatrix(); }
  hideHead(h) { const b = this.G.player.char.body; if (b.visible === h) b.visible = !h; }

  update(dt) {
    const G = this.G, inp = G.input, P = G.player;
    const sens = (G.state.settings.sensitivity || 1) * 0.0024;
    const lk = inp.look();
    const inv = G.state.settings.invertY ? -1 : 1;
    this.yaw -= lk.x * sens; this.pitch = clamp(this.pitch + lk.y * sens * inv, -0.75, 1.2);
    if (inp.wheel) this.zoom = clamp(this.zoom + inp.wheel * 0.6, -1.5, 6);
    const drv = G.player.vehicle && (G.player.state === 'drive' || G.player.state === 'ride'); if (inp.pressed('KeyC')) { if (drv) { this.cockpit = !this.cockpit; this.lookOff = 0; } else this.shoulder = -this.shoulder; }
    if (drv && this.cockpit && !this.override && G.player.vehicle.type !== 'bus') { // driver's eye view
      if (this.inCar && this.inCar !== G.player.vehicle) this.inCar.cockpit(false); this.inCar = G.player.vehicle; this.inCar.cockpit(true);
      const v = G.player.vehicle, st = v.spec.seat, pas = G.player.state === 'ride', c = Math.cos(v.heading), s = Math.sin(v.heading), x = pas ? -st[0] : st[0], z = st[2] + (v.type === 'moto' ? 0.05 : 0.02), idle = performance.now() - inp.lastLookTime > 1800; if (idle && Math.abs(v.speed) > 2) { this.yaw = angleDamp(this.yaw, v.heading, 4, dt); this.pitch = damp(this.pitch, 0.06, 3, dt); } const eye = v.pos.y + st[1] + (v.type === 'moto' ? 0.62 : 0.79) + v.yv; this.cam.position.set(v.pos.x + x * c + z * s, eye, v.pos.z - x * s + z * c); const cp = Math.cos(this.pitch), yb = this.yaw + (inp.padBack ? Math.PI : 0); this.cam.lookAt(this.cam.position.x + Math.sin(yb) * cp, eye - Math.sin(this.pitch), this.cam.position.z + Math.cos(yb) * cp); this.setFov(72, dt); this.setNear(0.06); this.hideHead(true); this.pivot.set(v.pos.x, v.pos.y + 1, v.pos.z); return; }
    this.setNear(0.2); this.hideHead(false); if (this.inCar) { this.inCar.cockpit(false); this.inCar = null; }
    if (this.override) {
      const o = this.override;
      this.cam.position.lerp(o.pos, 1 - Math.exp(-3 * dt));
      this.cam.lookAt(o.look);
      return;
    }
    const inside = G.mode === 'inside';
    const veh = P.vehicle && (P.state === 'drive' || P.state === 'ride');
    let target, dist, height, fov = 62, shoulder = this.shoulder;
    if (veh) {
      const v = P.vehicle;
      const len = v.spec.len;
      target = _o.set(v.pos.x, v.pos.y + v.spec.h * 0.75 + 0.6, v.pos.z);
      dist = Math.max(5.5, len * 1.25 + 1.5) + Math.min(4, Math.abs(v.speed) * 0.06) + this.zoom;
      shoulder = 0;
      fov = 62 + Math.min(14, Math.abs(v.speed) * 0.25);
      // auto-follow behind car if the player isn't looking around
      const idle = performance.now() - inp.lastLookTime > 1500;
      if (idle && Math.abs(v.speed) > 3) {
        const back = v.speed < -1 ? v.heading + Math.PI : v.heading;
        this.yaw = angleDamp(this.yaw, back, 2.2, dt);
        this.pitch = damp(this.pitch, 0.16, 1.5, dt);
      }
    } else {
      target = _o.set(P.pos.x, P.pos.y + 1.6, P.pos.z);
      const sprint = P.speedH > 4.5;
      dist = (inside ? 3.0 : 4.6) + (sprint ? 0.6 : 0) + this.zoom * (inside ? 0.3 : 1) - (inp.padAim || 0) * (inside ? 1 : 2.2); // L2 / LT: look closer
      fov = (sprint ? 68 : 62) - (inp.padAim || 0) * 12;
      if (P.state === 'sit') { dist = 3.2; target.y = P.pos.y + 1.1; }
      if (P.state === 'pray') { // low and from the side, so every posture is in view
        dist = inside ? 3 : 3.7; shoulder = 0; target.y = P.pos.y + 0.85; target.x += Math.sin(P.yaw) * 0.2; target.z += Math.cos(P.yaw) * 0.2;
        if (performance.now() - inp.lastLookTime > 2500) { const rel = wrapAngle(this.yaw - P.prayYaw), side = P.prayYaw + (rel < 0 ? -1.25 : 1.25); this.yaw = angleDamp(this.yaw, side, 1.6, dt); this.pitch = damp(this.pitch, 0.2, 1.6, dt); }
      }
    }
    this.curShoulder = damp(this.curShoulder, shoulder, 6, dt);
    // right vector of camera
    const yb = inp.padBack ? (veh ? P.vehicle.heading : P.yaw) + Math.PI : this.yaw; // R3 / RS held: look behind
    const rx = -Math.cos(yb), rz = Math.sin(yb);
    const tx = target.x + rx * this.curShoulder, ty = target.y, tz = target.z + rz * this.curShoulder;
    const lam = veh ? 12 : 18;
    if (this.pivot.lengthSq() === 0 || this.pivot.distanceTo(target) > 30) this.pivot.set(tx, ty, tz);
    this.pivot.x = damp(this.pivot.x, tx, lam, dt); this.pivot.y = damp(this.pivot.y, ty, veh ? 8 : 12, dt); this.pivot.z = damp(this.pivot.z, tz, lam, dt);
    // direction from pivot back to camera
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    _dir.set(-Math.sin(yb) * cp, sp, -Math.cos(yb) * cp);
    // collision against buildings
    const col = inside ? G.interiors.col : G.world.col;
    let hit = col.raycast(this.pivot, _dir, dist + 0.4);
    let want = Math.max(0.8, hit - 0.35);
    if (want < this.curDist) this.curDist = want; else this.curDist = damp(this.curDist, want, 3, dt);
    const cam = this.cam;
    cam.position.set(this.pivot.x + _dir.x * this.curDist, this.pivot.y + _dir.y * this.curDist, this.pivot.z + _dir.z * this.curDist);
    if (inside) cam.position.y = Math.min(cam.position.y, (G.interiors.ceilAt?.(cam.position.x, cam.position.z) || G.interiors.ceiling || 4) - 0.3);
    const gh = inside ? 0 : G.world.heightAt(cam.position.x, cam.position.z);
    if (cam.position.y < gh + 0.35) cam.position.y = gh + 0.35;
    if (this.shake > 0) { cam.position.x += (Math.random() - 0.5) * this.shake; cam.position.y += (Math.random() - 0.5) * this.shake; this.shake = Math.max(0, this.shake - dt * 2); }
    cam.lookAt(this.pivot.x, this.pivot.y + (veh ? 0 : 0.05), this.pivot.z);
    this.fov = damp(this.fov, fov, 3, dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
  forwardXZ() { return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; }
}
