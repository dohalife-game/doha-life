// Graphics presets: Low, Medium, High, Ultra
import { TileProps } from './props.js';
import { cityU } from './citymat.js';
export const PRESETS = {
  low: { px: 0.8, shadow: 0, range: 70, tiles: 1, far: 0.45, detail: 60, props: 0.45, ao: false, aa: false, post: false, traffic: 14, people: 14, park: 90 },
  medium: { px: 1, shadow: 1536, range: 60, tiles: 2, far: 0.7, detail: 110, props: 0.7, ao: false, aa: false, post: true, mirror: 10, traffic: 22, people: 24, park: 130 },
  high: { px: 1.25, shadow: 2048, range: 72, tiles: 3, far: 1, detail: 170, props: 1, ao: false, aa: true, post: true, mirror: 16, traffic: 30, people: 34, park: 170 },
  ultra: { px: 1.75, shadow: 4096, range: 110, tiles: 4, far: 1.35, detail: 260, props: 1.4, ao: true, aa: true, post: true, mirror: 24, traffic: 40, people: 46, park: 220 },
};
export function applyQuality(G, changed) {
  const s = G.state.settings, q = PRESETS[s.quality] || PRESETS.high; if (changed) { s.traffic = q.traffic; s.pedestrians = q.people; s.shadows = q.shadow > 0; s.viewDist = q.far; s.bloom = q.post; G.npcs?.setCount(q.people); if (G.traffic) G.traffic.target = q.traffic; }
  const px = Math.min(devicePixelRatio, q.px * (G.phone ? 1.3 : 1)); if (G.renderer.getPixelRatio() !== px) { G.renderer.setPixelRatio(px); G.composer.setPixelRatio(px); G.composer.setSize(innerWidth, innerHeight); }
  const L = G.sky.sun, sh = s.shadows && q.shadow > 0; G.renderer.shadowMap.enabled = sh; G.shadowRange = q.range; if (q.shadow && L.shadow.mapSize.x !== q.shadow) { L.shadow.mapSize.set(q.shadow, q.shadow); L.shadow.map?.dispose(); L.shadow.map = null; } const c = L.shadow.camera; c.left = c.bottom = -q.range; c.right = c.top = q.range; c.updateProjectionMatrix();
  G.world.radius = Math.max(1, Math.round(q.tiles * (s.viewDist < 0.7 ? 0.7 : 1))); G.world.detailD = q.detail; cityU.uFine.value = s.quality === 'low' ? 0 : 1; TileProps.dist = q.props; G.parkD = q.park; G.ao.enabled = q.ao; G.smaa.enabled = q.aa; G.bloom.enabled = s.bloom; G.wet.steps = q.post ? q.mirror : 0; if (q.mirror) G.wet.setSteps(q.mirror); G.useComposer = q.post && (s.bloom || q.ao || q.aa || !!q.mirror);
}
