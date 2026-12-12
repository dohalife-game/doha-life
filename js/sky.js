// Sky, sun, day/night cycle, weather (haze, fog, rain, sandstorm) and environment reflections
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { clamp, lerp, smoothstep, mulberry32 } from './util.js';

export const WEATHERS = {
  clear: { label: 'Clear', icon: '☀', near: 500, far: 5200, turb: 5, rain: 0, sand: 0, cloud: 0, wind: 0.6, tint: [0.78, 0.84, 0.9] },
  hazy: { label: 'Hazy', icon: '🌤', near: 220, far: 2600, turb: 12, rain: 0, sand: 0, cloud: 0.2, wind: 0.8, tint: [0.85, 0.83, 0.78] },
  fog: { label: 'Fog', icon: '🌫', near: 10, far: 320, turb: 14, rain: 0, sand: 0, cloud: 0.6, wind: 0.3, tint: [0.82, 0.84, 0.86] },
  rain: { label: 'Rain', icon: '🌧', near: 40, far: 900, turb: 18, rain: 1, sand: 0, cloud: 1, wind: 1.6, tint: [0.55, 0.6, 0.66] },
  sandstorm: { label: 'Sandstorm', icon: '🌪', near: 4, far: 170, turb: 20, rain: 0, sand: 1, cloud: 0.8, wind: 3.2, tint: [0.78, 0.6, 0.38] },
};

export class SkySystem {
  constructor(G) {
    this.G = G;
    const scene = G.scene;
    this.sky = new Sky(); this.sky.scale.setScalar(20000); scene.add(this.sky);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 6; u.rayleigh.value = 2; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.82;
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = -110; sc.right = 110; sc.top = 110; sc.bottom = -110; sc.near = 10; sc.far = 900;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun); scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xcfe3ff, 0xb59b74, 0.8); scene.add(this.hemi);
    this.moonLight = new THREE.DirectionalLight(0x8fa8d8, 0.0); scene.add(this.moonLight);
    scene.fog = new THREE.Fog(0xc9d6df, 350, 2600);
    // env reflections
    this.pmrem = new THREE.PMREMGenerator(G.renderer);
    this.envScene = new THREE.Scene(); this.envSky = new Sky(); this.envSky.scale.setScalar(1000); this.envScene.add(this.envSky);
    this.envTimer = 99; this.envRT = null;
    // stars + moon
    const sp = [], rng = mulberry32(3);
    for (let i = 0; i < 2500; i++) { const a = rng() * Math.PI * 2, b = Math.acos(rng() * 0.95); sp.push(Math.cos(a) * Math.sin(b) * 9000, Math.cos(b) * 9000, Math.sin(a) * Math.sin(b) * 9000); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(sg, this.starMat); this.stars.frustumCulled = false; scene.add(this.stars);
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(140, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf4f1e6, fog: false, transparent: true }));
    scene.add(this.moon);
    // rain
    const rn = 4000, rp = new Float32Array(rn * 6);
    for (let i = 0; i < rn; i++) { const x = (Math.random() - 0.5) * 90, y = Math.random() * 50, z = (Math.random() - 0.5) * 90; rp.set([x, y, z, x + 0.05, y - 0.9, z], i * 6); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xaabbd0, transparent: true, opacity: 0.0, fog: false }));
    this.rain.frustumCulled = false; scene.add(this.rain);
    // sand particles
    const sn = 5000, spp = new Float32Array(sn * 3);
    for (let i = 0; i < sn; i++) spp.set([(Math.random() - 0.5) * 80, Math.random() * 25, (Math.random() - 0.5) * 80], i * 3);
    const sgg = new THREE.BufferGeometry(); sgg.setAttribute('position', new THREE.BufferAttribute(spp, 3));
    this.sand = new THREE.Points(sgg, new THREE.PointsMaterial({ color: 0xc8955a, size: 0.12, transparent: true, opacity: 0, depthWrite: false }));
    this.sand.frustumCulled = false; scene.add(this.sand);

    this.weather = 'clear'; this.target = 'clear'; this.blend = 1;
    this.cur = { ...WEATHERS.clear };
    this.nextChange = 180;
    this.env = { night: 0, sunElev: 1, wind: 0.6, rain: 0, sand: 0, wet: 0, weather: 'clear', fogColor: new THREE.Color() };
    this.sunDir = new THREE.Vector3();
    this.lightning = 0;
  }

  setWeather(w, instant = false) {
    if (!WEATHERS[w]) return;
    this.target = w; this.blend = instant ? 1 : 0;
    if (instant) { this.weather = w; Object.assign(this.cur, WEATHERS[w]); }
  }

  update(dt, minutes) {
    const G = this.G;
    // weather scheduling (in game minutes)
    this.nextChange -= dt * G.timeScale;
    if (this.nextChange <= 0 && !G.state.settings.lockWeather) {
      const r = Math.random(), h = minutes / 60;
      let w = 'clear';
      if (h > 3 && h < 8 && r < 0.18) w = 'fog';
      else if (r < 0.5) w = 'clear'; else if (r < 0.72) w = 'hazy'; else if (r < 0.84) w = 'rain'; else if (r < 0.95) w = 'sandstorm'; else w = 'clear';
      this.setWeather(w);
      this.nextChange = 120 + Math.random() * 200;
    }
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 25);
      const T = WEATHERS[this.target];
      for (const k of ['near', 'far', 'turb', 'rain', 'sand', 'cloud', 'wind']) this.cur[k] = lerp(this.cur[k], T[k], Math.min(1, dt * 0.15 + (this.blend >= 1 ? 1 : 0)));
      this.cur.tint = this.cur.tint.map((v, i) => lerp(v, T.tint[i], Math.min(1, dt * 0.15)));
      if (this.blend >= 1) { this.weather = this.target; }
    }
    const W = this.cur;
    // sun
    const rise = 6 * 60 + 5, set = 17 * 60 + 5;
    const f = (minutes - rise) / (set - rise);
    let elev, az;
    if (f >= 0 && f <= 1) { elev = Math.sin(f * Math.PI) * 0.92; az = f * Math.PI; }
    else { const nf = f < 0 ? (minutes + 1440 - set) / (1440 - (set - rise)) : (minutes - set) / (1440 - (set - rise)); elev = -Math.sin(nf * Math.PI) * 0.8; az = Math.PI + nf * Math.PI; }
    const ce = Math.cos(elev);
    this.sunDir.set(Math.cos(az) * ce, Math.sin(elev), Math.sin(az) * ce * 0.55).normalize();
    const day = smoothstep(-0.12, 0.18, this.sunDir.y);
    const night = 1 - smoothstep(-0.2, 0.05, this.sunDir.y);
    const golden = smoothstep(0.35, 0.02, this.sunDir.y) * smoothstep(-0.12, 0.02, this.sunDir.y);
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(this.sunDir).multiplyScalar(1000);
    u.turbidity.value = W.turb + golden * 4; u.rayleigh.value = lerp(1.2, 3.5, golden) * (1 - W.cloud * 0.5) + night * 0.5;
    u.mieCoefficient.value = 0.004 + W.cloud * 0.02; u.mieDirectionalG.value = 0.8;
    // lights
    const cloudDim = 1 - W.cloud * 0.55 - W.sand * 0.25;
    const sunCol = new THREE.Color().setRGB(1, lerp(0.96, 0.62, golden), lerp(0.9, 0.38, golden));
    this.sun.color.copy(sunCol);
    this.sun.intensity = 3.2 * day * cloudDim;
    this.sun.castShadow = day > 0.02 && G.state.settings.shadows;
    this.hemi.intensity = lerp(0.24, 0.55, day) * (1 + W.cloud * 0.3);
    this.hemi.color.setRGB(lerp(0.35, 0.8, day) * W.tint[0] + golden * 0.2, lerp(0.42, 0.88, day) * W.tint[1], lerp(0.65, 1.0, day) * W.tint[2]);
    this.hemi.groundColor.setRGB(lerp(0.12, 0.7, day), lerp(0.1, 0.6, day), lerp(0.12, 0.45, day));
    this.moonLight.intensity = night * 0.6;
    this.moonLight.position.copy(this.sunDir).multiplyScalar(-500);
    // follow player with the shadow camera (texel snapped)
    const tgt = G.focus;
    const snap = (G.shadowRange || 110) * 2 / this.sun.shadow.mapSize.x;
    const tx = Math.round(tgt.x / snap) * snap, tz = Math.round(tgt.z / snap) * snap;
    const sd = this.sunDir.y > 0 ? this.sunDir : new THREE.Vector3(0.3, 1, 0.2).normalize();
    this.sun.position.set(tx + sd.x * 400, sd.y * 400, tz + sd.z * 400);
    this.sun.target.position.set(tx, 0, tz); this.sun.target.updateMatrixWorld();
    // fog colour from sky tone
    const fog = G.scene.fog;
    const dayFog = new THREE.Color(0.75 * W.tint[0], 0.8 * W.tint[1], 0.86 * W.tint[2]);
    const sunsetFog = new THREE.Color(0.95, 0.62, 0.42);
    const nightFog = new THREE.Color(0.04, 0.06, 0.11);
    const fc = dayFog.clone().lerp(sunsetFog, golden * 0.75 * (1 - W.sand));
    fc.lerp(nightFog, night);
    if (W.sand > 0.01) fc.lerp(new THREE.Color(0.72, 0.52, 0.3).multiplyScalar(lerp(1, 0.25, night)), W.sand);
    fog.color.copy(fc);
    const qual = G.state.settings.viewDist || 1;
    fog.near = W.near * lerp(1, 0.6, night); fog.far = W.far * qual * lerp(1, 0.75, night);
    this.env.fogColor.copy(fc);
    // when foggy, show fog colour as background instead of sky
    this.sky.visible = W.far > 600 && night < 0.97;
    G.scene.background = this.sky.visible ? null : fc;
    // stars/moon
    this.starMat.opacity = night * (1 - W.cloud) * 0.9;
    this.moon.position.set(G.camera.position.x - this.sunDir.x * 8000, Math.max(800, -this.sunDir.y * 8000), G.camera.position.z - this.sunDir.z * 8000);
    this.moon.material.opacity = night * (1 - W.cloud * 0.8);
    this.stars.position.copy(G.camera.position);
    // precipitation
    const cam = G.camera.position;
    this.rain.material.opacity = W.rain * 0.55;
    this.rain.visible = W.rain > 0.02;
    if (this.rain.visible) {
      const p = this.rain.geometry.attributes.position, a = p.array;
      for (let i = 0; i < a.length; i += 6) {
        a[i + 1] -= dt * 28; a[i + 4] -= dt * 28;
        if (a[i + 4] < -2) { a[i + 1] += 50; a[i + 4] += 50; }
      }
      p.needsUpdate = true; this.rain.position.set(cam.x, cam.y - 20, cam.z);
    }
    this.sand.material.opacity = W.sand * 0.75; this.sand.visible = W.sand > 0.02;
    if (this.sand.visible) {
      const p = this.sand.geometry.attributes.position, a = p.array;
      for (let i = 0; i < a.length; i += 3) { a[i] += dt * 14; a[i + 2] += dt * 4 * Math.sin(i); if (a[i] > 40) a[i] -= 80; if (a[i + 2] > 40) a[i + 2] -= 80; if (a[i + 2] < -40) a[i + 2] += 80; }
      p.needsUpdate = true; this.sand.position.set(cam.x, cam.y - 8, cam.z);
    }
    // lightning flashes during rain
    if (W.rain > 0.6 && Math.random() < dt * 0.05) this.lightning = 1;
    if (this.lightning > 0) { this.hemi.intensity += this.lightning * 2.5; this.lightning = Math.max(0, this.lightning - dt * 4); if (this.lightning > 0.8 && Math.random() < 0.02) G.audio?.thunder(); }
    // exposure
    G.renderer.toneMappingExposure = lerp(0.85, 0.62, day) * (1 + night * 0.25) * (1 + W.cloud * 0.1);
    // env map refresh
    this.envTimer += dt;
    if (this.envTimer > 7) {
      this.envTimer = 0;
      const eu = this.envSky.material.uniforms;
      for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) eu[k].value = u[k].value;
      eu.sunPosition.value.copy(u.sunPosition.value);
      if (this.envRT) this.envRT.dispose();
      this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 2000);
      G.scene.environment = this.envRT.texture;
      G.scene.environmentIntensity = lerp(0.05, 0.35, day) * cloudDim + 0.03;
    }
    Object.assign(this.env, { night, day, golden, sunElev: this.sunDir.y, wind: W.wind, rain: W.rain, sand: W.sand, weather: this.weather, target: this.target });
    this.env.wet = clamp(this.env.wet + (W.rain > 0.3 ? dt * 0.02 : -dt * 0.005), 0, 1);
    return this.env;
  }
}
