// Soft contact shadows under people and cars, for when the sun casts none: indoors, and on the Low graphics setting
import * as THREE from 'three';
const MAX = 160, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export class Blobs {
  constructor(G) {
    this.G = G; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), d = x.createImageData(64, 64);
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const u = Math.abs(i / 31.5 - 1), v = Math.abs(j / 31.5 - 1), r = Math.min(1, (u ** 2.6 + v ** 2.6) ** (1 / 2.6)), a = 1 - r; d.data[(j * 64 + i) * 4 + 3] = 255 * Math.min(1, a * a * (3 - 2 * a) * 1.15); }
    x.putImageData(d, 0, 0); const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), MAX);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 1; G.scene.add(this.mesh);
  }
  update() {
    const G = this.G, M = this.mesh, inside = G.mode === 'inside', on = inside || !G.renderer.shadowMap.enabled; M.visible = on; if (!on) return;
    let n = 0; const P = G.player, f = G.focus;
    const put = (x, y, z, w, l, h) => { if (n >= MAX || Math.abs(x - f.x) > 70 || Math.abs(z - f.z) > 70) return; M.setMatrixAt(n++, _m.compose(_p.set(x, y + 0.012, z), _q.setFromAxisAngle(UP, h), _s.set(w, 1, l))); };
    const who = (p, yaw, mode) => { const low = mode === 'sujud' || mode === 'down', o = low ? 0.25 : 0; put(p.x + Math.sin(yaw) * o, inside ? 0 : G.world.footAt(p.x, p.z), p.z + Math.cos(yaw) * o, 0.95, low ? 1.6 : 0.95, yaw); };
    if (!P.vehicle) who(P.pos, P.yaw, P.lastAnim?.mode);
    if (G.net) for (const r of G.net.players.values()) if (r.root.visible && !r.vehicle && r.anim !== 'drive') who(r.pos, r.yaw, r.anim);
    if (!inside) {
      for (const k of G.npcs.list) if (k.root.visible) who(k.pos, 0, k.mode);
      for (const v of G.vehicles.list) if (v.group.visible) put(v.pos.x, G.world.heightAt(v.pos.x, v.pos.z), v.pos.z, v.spec.w * 1.35, v.spec.len * 1.16, v.heading);
    }
    else for (const k of G.crowd.list) who(k.pos, k.yaw, k.mode);
    M.count = n; M.instanceMatrix.needsUpdate = true;
  }
}
