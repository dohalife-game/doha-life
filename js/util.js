// Small shared helpers
// The city map is loaded from a public copy (index.html says where), then its backup address; the game server is the last resort.
const mapBase = document.querySelector('meta[name="map-base"]')?.content || '';
const mapSources = mapBase ? [...new Set([mapBase, mapBase.replace('//cdn.jsdelivr.net/', '//fastly.jsdelivr.net/')])].map(url => ({ url, fails: 0 })) : [];
export async function mapFetch(path) {
  for (const s of mapSources) {
    if (s.fails >= 3) continue;
    try { const r = await fetch(s.url + path, { signal: AbortSignal.timeout(12000) }); if (r.ok) { s.fails = 0; return r; } } catch (e) { }
    s.fails++;
  }
  const r = await fetch('data/map/' + path); if (!r.ok) throw new Error('map ' + r.status); return r;
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;

export function wrapAngle(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}
export function angleDamp(a, b, lambda, dt) {
  return a + wrapAngle(b - a) * (1 - Math.exp(-lambda * dt));
}

export function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, z) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
export function fbm(x, z, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * noise2(x * f, z * f); f *= 2; a *= 0.5; }
  return s;
}

export function pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }

export function fmtQAR(n) {
  const neg = n < 0; n = Math.abs(Math.round(n));
  return (neg ? '-' : '') + 'QAR ' + n.toLocaleString('en-US');
}

export function fmtTime(minutes) {
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60), mm = m % 60;
  return String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}

export function dist2(ax, az, bx, bz) { const dx = ax - bx, dz = az - bz; return Math.sqrt(dx * dx + dz * dz); }

export const nextFrame = () => new Promise(r => { requestAnimationFrame(() => r()); setTimeout(r, 120); }); // the timer keeps loading going in a hidden tab
