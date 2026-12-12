// Geometry accumulation: static city geometry is appended into per-material, per-chunk buffers
// and turned into a small number of large meshes (few draw calls, frustum culled by chunk).
import * as THREE from 'three';

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();
const _mat = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class GeoAccum {
  constructor() { this.pos = []; this.nor = []; this.uv = []; }
  get count() { return this.pos.length / 3; }

  tri(a, b, c, ua, ub, uc) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.pos.push(...a, ...b, ...c);
    this.nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.uv.push(...ua, ...ub, ...uc);
  }
  // counter-clockwise quad a,b,c,d (seen from the front)
  quad(a, b, c, d, ua = [0, 0], ub = [1, 0], uc = [1, 1], ud = [0, 1]) {
    this.tri(a, b, c, ua, ub, uc);
    this.tri(a, c, d, ua, uc, ud);
  }

  addGeometry(geo, matrix, uvScale = null) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    _m3.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      this.pos.push(_v.x, _v.y, _v.z);
      if (n) { _n.fromBufferAttribute(n, i).applyMatrix3(_m3).normalize(); this.nor.push(_n.x, _n.y, _n.z); }
      else this.nor.push(0, 1, 0);
      if (u) { const su = uvScale ? uvScale[0] : 1, sv = uvScale ? uvScale[1] : 1; this.uv.push(u.getX(i) * su, u.getY(i) * sv); }
      else this.uv.push(0, 0);
    }
    if (g !== geo) g.dispose();
  }

  // Add a THREE geometry placed at x,y,z with rotation ry and scale
  place(geo, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, uvScale = null, rx = 0, rz = 0) {
    _q.setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    _mat.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    this.addGeometry(geo, _mat, uvScale);
  }

  // Box with UVs in metres on every face. Rotated about Y by rot around its centre.
  box(cx, cy, cz, w, h, d, rot = 0, uvs = 1) {
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const c = Math.cos(rot), s = Math.sin(rot);
    const P = (x, y, z) => [cx + x * c + z * s, cy + y, cz - x * s + z * c];
    const v = [P(-hw, -hh, hd), P(hw, -hh, hd), P(hw, hh, hd), P(-hw, hh, hd), P(-hw, -hh, -hd), P(hw, -hh, -hd), P(hw, hh, -hd), P(-hw, hh, -hd)];
    const k = 1 / uvs;
    this.quad(v[0], v[1], v[2], v[3], [0, 0], [w * k, 0], [w * k, h * k], [0, h * k]); // +z
    this.quad(v[5], v[4], v[7], v[6], [0, 0], [w * k, 0], [w * k, h * k], [0, h * k]); // -z
    this.quad(v[1], v[5], v[6], v[2], [0, 0], [d * k, 0], [d * k, h * k], [0, h * k]); // +x
    this.quad(v[4], v[0], v[3], v[7], [0, 0], [d * k, 0], [d * k, h * k], [0, h * k]); // -x
    this.quad(v[3], v[2], v[6], v[7], [0, 0], [w * k, 0], [w * k, d * k], [0, d * k]); // top
    this.quad(v[4], v[5], v[1], v[0], [0, 0], [w * k, 0], [w * k, d * k], [0, d * k]); // bottom
  }

  // Four vertical sides only (for building facades). v measured from y0 (+vOff) in metres.
  sides(cx, cz, y0, w, h, d, rot = 0, vOff = 0) {
    const hw = w / 2, hd = d / 2, c = Math.cos(rot), s = Math.sin(rot);
    const P = (x, y, z) => [cx + x * c + z * s, y, cz - x * s + z * c];
    const y1 = y0 + h;
    const pts = [[-hw, hd], [hw, hd], [hw, -hd], [-hw, -hd]];
    let u = 0;
    for (let i = 0; i < 4; i++) {
      const a = pts[i], b = pts[(i + 1) % 4];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.quad(P(a[0], y0, a[1]), P(b[0], y0, b[1]), P(b[0], y1, b[1]), P(a[0], y1, a[1]),
        [u, vOff], [u + len, vOff], [u + len, vOff + h], [u, vOff + h]);
      u += len;
    }
  }
  top(cx, y, cz, w, d, rot = 0) {
    const hw = w / 2, hd = d / 2, c = Math.cos(rot), s = Math.sin(rot);
    const P = (x, z) => [cx + x * c + z * s, y, cz - x * s + z * c];
    this.quad(P(-hw, hd), P(hw, hd), P(hw, -hd), P(-hw, -hd), [0, 0], [w, 0], [w, d], [0, d]);
  }
  // Horizontal quad (ground decal) from axis-aligned rectangle
  flat(x0, z0, x1, z1, y, uvScale = 1) {
    const k = 1 / uvScale;
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [x0 * k, -z1 * k], [x1 * k, -z1 * k], [x1 * k, -z0 * k], [x0 * k, -z0 * k]);
  }

  toGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

export class Bins {
  constructor(chunk = 360) { this.chunk = chunk; this.map = new Map(); }
  get(matKey, x = 0, z = 0) {
    const k = matKey + '|' + Math.floor(x / this.chunk) + '|' + Math.floor(z / this.chunk);
    let b = this.map.get(k);
    if (!b) { b = { matKey, acc: new GeoAccum() }; this.map.set(k, b); }
    return b.acc;
  }
  build(materials, parent, noShadow = new Set()) {
    const meshes = [];
    for (const { matKey, acc } of this.map.values()) {
      if (!acc.count) continue;
      const mat = materials[matKey];
      if (!mat) { console.warn('missing material', matKey); continue; }
      const mesh = new THREE.Mesh(acc.toGeometry(), mat);
      mesh.castShadow = !noShadow.has(matKey);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      parent.add(mesh); meshes.push(mesh);
    }
    this.map.clear();
    return meshes;
  }
}

// Collision world: axis-aligned boxes and circles in a spatial hash (XZ plane), with height.
export class Colliders {
  constructor(cell = 40) { this.cell = cell; this.grid = new Map(); this.all = []; this._stamp = 0; }
  _key(i, j) { return i * 100003 + j; }
  _insert(c) {
    const cs = this.cell;
    const i0 = Math.floor(c.minX / cs), i1 = Math.floor(c.maxX / cs), j0 = Math.floor(c.minZ / cs), j1 = Math.floor(c.maxZ / cs);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = this._key(i, j); let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(c);
    }
    this.all.push(c);
  }
  box(minX, minZ, maxX, maxZ, h = 50, y0 = 0, tag = null) {
    const c = { t: 0, minX, minZ, maxX, maxZ, y0, h, tag, s: 0 }; this._insert(c); return c;
  }
  // rotated rectangle -> approximate with an oriented box handled as AABB if near axis aligned
  rbox(cx, cz, w, d, rot = 0, h = 50, y0 = 0, tag = null) {
    const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
    const hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2;
    return this.box(cx - hw, cz - hd, cx + hw, cz + hd, h, y0, tag);
  }
  circle(x, z, r, h = 50, y0 = 0, tag = null) {
    const c = { t: 1, x, z, r, minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, y0, h, tag, s: 0 }; this._insert(c); return c;
  }
  // building footprint: pts = [[x,z],...] closed polygon
  poly(pts, h) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of pts) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } const o = { t: 2, p: pts, minX: a, minZ: b, maxX: c, maxZ: d, y0: 0, h, s: 0 }; this._insert(o); return o; }
  // thin wall or fence
  seg(x0, z0, x1, z1, r, h) { const o = { t: 3, x0, z0, x1, z1, r, minX: Math.min(x0, x1) - r, maxX: Math.max(x0, x1) + r, minZ: Math.min(z0, z1) - r, maxZ: Math.max(z0, z1) + r, y0: 0, h, s: 0 }; this._insert(o); return o; }
  bounds() { const b = [1e9, 1e9, -1e9, -1e9]; for (const c of this.all) { b[0] = Math.min(b[0], c.minX); b[1] = Math.min(b[1], c.minZ); b[2] = Math.max(b[2], c.maxX); b[3] = Math.max(b[3], c.maxZ); } return b; }
  query(minX, minZ, maxX, maxZ, out = []) {
    out.length = 0; const st = ++this._stamp, cs = this.cell;
    const i0 = Math.floor(minX / cs), i1 = Math.floor(maxX / cs), j0 = Math.floor(minZ / cs), j1 = Math.floor(maxZ / cs);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = this.grid.get(this._key(i, j)); if (!a) continue;
      for (const c of a) { if (c.s === st) continue; c.s = st; if (c.maxX < minX || c.minX > maxX || c.maxZ < minZ || c.minZ > maxZ) continue; out.push(c); }
    }
    return out;
  }
  // Push a circle at p (object with x,z) of radius r out of colliders. y = feet height. returns collision normal or null
  resolve(p, r, y = 0, height = 1.8) {
    const list = this.query(p.x - r, p.z - r, p.x + r, p.z + r, this._tmp || (this._tmp = []));
    let hit = null;
    for (const c of list) {
      if (y > c.y0 + c.h - 0.35 || y + height < c.y0) continue;
      if (c.t === 0) {
        const qx = Math.max(c.minX, Math.min(p.x, c.maxX)), qz = Math.max(c.minZ, Math.min(p.z, c.maxZ));
        let dx = p.x - qx, dz = p.z - qz; const d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-8) { const d = Math.sqrt(d2); dx /= d; dz /= d; p.x = qx + dx * r; p.z = qz + dz * r; hit = { nx: dx, nz: dz }; }
          else { // inside: push out the nearest side
            const l = p.x - c.minX, rr = c.maxX - p.x, t = p.z - c.minZ, b = c.maxZ - p.z, m = Math.min(l, rr, t, b);
            if (m === l) { p.x = c.minX - r; hit = { nx: -1, nz: 0 }; } else if (m === rr) { p.x = c.maxX + r; hit = { nx: 1, nz: 0 }; }
            else if (m === t) { p.z = c.minZ - r; hit = { nx: 0, nz: -1 }; } else { p.z = c.maxZ + r; hit = { nx: 0, nz: 1 }; }
          }
        }
      } else if (c.t === 2) {
        const q = c.p, n = q.length; let best = 1e9, bx = 0, bz = 0, inn = false;
        for (let i = 0, j = n - 1; i < n; j = i++) { const a = q[j], b = q[i], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((p.x - a[0]) * ex + (p.z - a[1]) * ez) / (ex * ex + ez * ez || 1))), qx = a[0] + ex * t, qz = a[1] + ez * t, d = (p.x - qx) ** 2 + (p.z - qz) ** 2; if (d < best) { best = d; bx = qx; bz = qz; } if ((a[1] > p.z) !== (b[1] > p.z) && p.x < ex * (p.z - a[1]) / ez + a[0]) inn = !inn; }
        const d = Math.sqrt(best); if (inn || d < r) { let nx = p.x - bx, nz = p.z - bz; if (d > 1e-5) { nx /= d; nz /= d; } else { nx = 1; nz = 0; } if (inn) { nx = -nx; nz = -nz; } p.x = bx + nx * r; p.z = bz + nz * r; hit = { nx, nz }; }
      } else if (c.t === 3) {
        const ex = c.x1 - c.x0, ez = c.z1 - c.z0, t = Math.max(0, Math.min(1, ((p.x - c.x0) * ex + (p.z - c.z0) * ez) / (ex * ex + ez * ez || 1))); let dx = p.x - c.x0 - ex * t, dz = p.z - c.z0 - ez * t; const d = Math.hypot(dx, dz), m = c.r + r; if (d < m) { if (d < 1e-5) { dx = 1; dz = 0; } else { dx /= d; dz /= d; } p.x = c.x0 + ex * t + dx * m; p.z = c.z0 + ez * t + dz * m; hit = { nx: dx, nz: dz }; }
      } else {
        let dx = p.x - c.x, dz = p.z - c.z; const d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m) { if (d < 1e-6) { dx = 1; dz = 0; } else { dx /= d; dz /= d; } p.x = c.x + dx * m; p.z = c.z + dz * m; hit = { nx: dx, nz: dz }; }
      }
    }
    return hit;
  }
  // 3D ray cast against colliders, returns distance or maxDist
  raycast(o, d, maxDist) {
    let best = maxDist;
    const steps = Math.ceil(maxDist / (this.cell * 0.5)) + 1;
    const ex = o.x + d.x * maxDist, ez = o.z + d.z * maxDist;
    const list = this.query(Math.min(o.x, ex) - 1, Math.min(o.z, ez) - 1, Math.max(o.x, ex) + 1, Math.max(o.z, ez) + 1, this._tmp2 || (this._tmp2 = []));
    for (const c of list) {
      if (c.t === 1 && c.r < 0.7) continue; // thin poles/trunks don't block the camera
      let t;
      if (c.t === 0) t = rayBox(o, d, c.minX, c.y0, c.minZ, c.maxX, c.y0 + c.h, c.maxZ);
      else if (c.t === 2) t = rayPoly(o, d, c); else if (c.t === 3) continue;
      else t = rayCyl(o, d, c.x, c.z, c.r, c.y0, c.y0 + c.h);
      if (t !== null && t < best) best = t;
    }
    return best;
  }
  clear() { this.grid.clear(); this.all.length = 0; }
}

function rayBox(o, d, x0, y0, z0, x1, y1, z1) {
  let tmin = 0, tmax = Infinity;
  const ax = [[o.x, d.x, x0, x1], [o.y, d.y, y0, y1], [o.z, d.z, z0, z1]];
  for (const [oo, dd, a, b] of ax) {
    if (Math.abs(dd) < 1e-9) { if (oo < a || oo > b) return null; continue; }
    let t1 = (a - oo) / dd, t2 = (b - oo) / dd; if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) return null;
  }
  return tmin;
}
function rayPoly(o, d, c) { let best = null; const q = c.p; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const a = q[j], ex = q[i][0] - a[0], ez = q[i][1] - a[1], det = d.x * -ez + d.z * ex; if (Math.abs(det) < 1e-9) continue; const ax = a[0] - o.x, az = a[1] - o.z, t = (ax * -ez + az * ex) / det, u = (d.x * az - d.z * ax) / det; if (t < 0 || u < 0 || u > 1) continue; const y = o.y + d.y * t; if (y > c.h || y < -1) continue; if (best === null || t < best) best = t; } return best; }
function rayCyl(o, d, cx, cz, r, y0, y1) {
  const ox = o.x - cx, oz = o.z - cz;
  const a = d.x * d.x + d.z * d.z, b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - r * r;
  if (c < 0) { return (o.y >= y0 && o.y <= y1) ? 0 : null; }
  if (a < 1e-9) return null;
  const disc = b * b - 4 * a * c; if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0) return null;
  const y = o.y + d.y * t; if (y < y0 || y > y1) return null;
  return t;
}
