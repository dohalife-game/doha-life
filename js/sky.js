// Sky, sun, day/night cycle, weather (haze, fog, rain, sandstorm) and environment reflections
import * as THREE from 'three';
import { cityNoise, cityU } from './citymat.js';
import { clamp, lerp, smoothstep, mulberry32 } from './util.js';

export const WEATHERS = {
  clear: { label: 'Clear', icon: '☀', near: 500, far: 5200, turb: 5, rain: 0, sand: 0, cloud: 0, wind: 0.6, tint: [0.78, 0.84, 0.9] },
  hazy: { label: 'Hazy', icon: '🌤', near: 220, far: 2600, turb: 12, rain: 0, sand: 0, cloud: 0.2, wind: 0.8, tint: [0.85, 0.83, 0.78] },
  fog: { label: 'Fog', icon: '🌫', near: 10, far: 320, turb: 14, rain: 0, sand: 0, cloud: 0.6, wind: 0.3, tint: [0.82, 0.84, 0.86] },
  rain: { label: 'Rain', icon: '🌧', near: 40, far: 900, turb: 18, rain: 1, sand: 0, cloud: 1, wind: 1.6, tint: [0.55, 0.6, 0.66] },
  sandstorm: { label: 'Sandstorm', icon: '🌪', near: 4, far: 170, turb: 20, rain: 0, sand: 1, cloud: 0.8, wind: 3.2, tint: [0.78, 0.6, 0.38] },
};

// Sky dome: deep blue overhead, pale dusty haze at the horizon, sun glow, drifting clouds
function skyMaterial(disc) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, defines: { DISC: disc ? 1 : 0 },
    uniforms: { uDir: { value: new THREE.Vector3(0, 1, 0) }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uFogC: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uGlow: { value: 1 }, uGold: { value: 0 }, uCloud: { value: 0 }, uLight: { value: 1 }, uTime: { value: 0 }, uNoise: { value: cityNoise() } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vDir; uniform vec3 uDir, uZen, uHor, uFogC, uSunC; uniform float uGlow, uGold, uCloud, uLight, uTime; uniform sampler2D uNoise;
      float fbm( vec2 p ) { return texture2D( uNoise, p ).r * 0.56 + texture2D( uNoise, p * 2.7 + 0.31 ).g * 0.28 + texture2D( uNoise, p * 6.1 + 0.7 ).g * 0.16; }
      void main() {
        vec3 d = normalize( vDir ); float h = max( d.y, 0.0 ), mu = max( dot( d, uDir ), 0.0 );
        float az = 0.5 + 0.5 * dot( normalize( d.xz + 1e-5 ), normalize( uDir.xz + 1e-5 ) );
        vec3 hor = mix( uHor, uSunC * 1.05, uGold * pow( az, 3.0 ) * 0.85 ), col = mix( hor, uZen, 1.0 - exp( - h * 3.6 ) );
        col += uSunC * uGlow * ( pow( mu, 5.0 ) * 0.07 + pow( mu, 40.0 ) * 0.16 + pow( mu, 420.0 ) * 0.9 );
        #if DISC == 1
          col += uSunC * uGlow * smoothstep( 0.99988, 0.99996, mu ) * 40.0;
        #endif
        if ( d.y > 0.015 ) {
          vec2 p = d.xz / ( d.y + 0.16 ); float n = fbm( p * 0.052 + uTime * 0.00035 ), th = mix( 0.6, 0.24, uCloud ), den = smoothstep( th, th + mix( 0.2, 0.32, uCloud ), n );
          float n2 = fbm( p * 0.052 + uTime * 0.00035 + uDir.xz * 0.018 ), lit = clamp( 0.62 + ( n - n2 ) * 5.0 - den * uCloud * 0.35, 0.0, 1.0 );
          float ci = smoothstep( 0.5, 0.95, texture2D( uNoise, vec2( p.x * 0.028 + p.y * 0.012, p.y * 0.14 - p.x * 0.03 ) + uTime * 0.0002 ).r ) * 0.3 * ( 1.0 - uCloud );
          vec3 sun = mix( vec3( 1.0 ), uSunC, 0.25 + uGold * 0.75 ), cc = mix( mix( uZen, uHor, 0.7 ) * 0.75, sun * mix( 1.0, 0.62, uCloud ), lit ) * uLight;
          float f = smoothstep( 0.015, 0.2, d.y ); col = mix( col, sun * uLight * 0.95, ci * f ); col = mix( col, cc, den * f * 0.92 );
        }
        col = mix( uFogC, col, smoothstep( -0.015, 0.11, d.y ) );
        gl_FragColor = vec4( col, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}

const _sx = new THREE.Vector3(), _sy = new THREE.Vector3(), _sz = new THREE.Vector3();
export class SkySystem {
  constructor(G) {
    this.G = G;
    const scene = G.scene;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), skyMaterial(true)); this.sky.frustumCulled = false; this.sky.renderOrder = 60; scene.add(this.sky);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = -110; sc.right = 110; sc.top = 110; sc.bottom = -110; sc.near = 60; sc.far = 640;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0001; this.sun.shadow.normalBias = 0.1;
    scene.add(this.sun); scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xcfe3ff, 0xb59b74, 0.8); scene.add(this.hemi);
    this.moonLight = new THREE.DirectionalLight(0x8fa8d8, 0.0); scene.add(this.moonLight);
    scene.fog = new THREE.Fog(0xc9d6df, 350, 2600);
    // env reflections
    this.pmrem = new THREE.PMREMGenerator(G.renderer);
    // what shiny things reflect: the sky, sandy ground and a ring of buildings
    this.envScene = new THREE.Scene(); this.envSky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), skyMaterial(false)); this.envSky.frustumCulled = false; this.envScene.add(this.envSky);
    this.envGround = new THREE.Mesh(new THREE.CircleGeometry(880, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial()); this.envGround.position.y = -3; this.envScene.add(this.envGround);
    { const r = mulberry32(12), n = 70, box = this.envCity = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial(), n), m = new THREE.Matrix4(), c = new THREE.Color(); for (let k = 0; k < n; k++) { const a = k / n * 6.2832 + r() * 0.05, d = 130 + r() * 260, w = 14 + r() * 26; m.makeRotationY(-a).setPosition(Math.cos(a) * d, -3, Math.sin(a) * d).scale(new THREE.Vector3(w, 10 + r() * r() * 85, w)); box.setMatrixAt(k, m); box.setColorAt(k, c.setHSL(0.09 + r() * 0.03, 0.2, 0.32 + r() * 0.3)); } this.envScene.add(box); }
    this.envTimer = 99; this.envRT = null;
    // stars + moon
    const sp = [], rng = mulberry32(3);
    for (let i = 0; i < 2500; i++) { const a = rng() * Math.PI * 2, b = Math.acos(rng() * 0.95); sp.push(Math.cos(a) * Math.sin(b) * 9000, Math.cos(b) * 9000, Math.sin(a) * Math.sin(b) * 9000); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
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
    const u = this.sky.material.uniforms, grey = Math.max(W.cloud * 0.85, W.sand);
    // lights
    const cloudDim = 1 - W.cloud * 0.55 - W.sand * 0.25;
    const sunCol = new THREE.Color().setRGB(1, lerp(0.96, 0.62, golden), lerp(0.9, 0.38, golden));
    this.sun.color.copy(sunCol);
    this.sun.intensity = 4.5 * day * cloudDim * (1 - W.cloud * 0.45);
    this.sun.castShadow = day > 0.02 && G.state.settings.shadows;
    this.hemi.intensity = lerp(0.22, 0.22, day) * (1 + W.cloud * 1.4);
    this.hemi.color.setRGB(lerp(0.35, 0.8, day) * W.tint[0] + golden * 0.2, lerp(0.42, 0.88, day) * W.tint[1], lerp(0.65, 1.0, day) * W.tint[2]);
    this.hemi.groundColor.setRGB(lerp(0.12, 0.7, day), lerp(0.1, 0.6, day), lerp(0.12, 0.45, day));
    this.moonLight.intensity = night * 0.6;
    this.moonLight.position.copy(this.sunDir).multiplyScalar(-500);
    // the shadow map covers what the camera looks at; it moves in whole shadow pixels so edges do not shimmer
    const tgt = G.focus, R = G.shadowRange || 72, snap = R * 2 / this.sun.shadow.mapSize.x, cy = G.cam ? G.cam.yaw : 0, fw = G.mode === 'inside' ? 0 : R * 0.7;
    const sd = this.sunDir.y > 0 ? this.sunDir : new THREE.Vector3(0.3, 1, 0.2).normalize(), ax = _sx.set(sd.z, 0, -sd.x).normalize(), ay = _sy.crossVectors(sd, ax);
    const px = tgt.x + Math.sin(cy) * fw, pz = tgt.z + Math.cos(cy) * fw, qx = Math.round((px * ax.x + pz * ax.z) / snap) * snap, qy = Math.round((px * ay.x + pz * ay.z) / snap) * snap, dp = px * sd.x + pz * sd.z, c3 = _sz.copy(ax).multiplyScalar(qx).addScaledVector(ay, qy).addScaledVector(sd, dp);
    this.sun.position.copy(c3).addScaledVector(sd, 400);
    this.sun.target.position.copy(c3); this.sun.target.updateMatrixWorld();
    // sky colours; the haze on far buildings is the colour of the sky at the horizon
    const tint = W.tint, mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), dim = lerp(1, 0.62, W.cloud * (W.rain > 0.2 ? 1 : 0.3));
    let zen = mix3([0.072, 0.2, 0.5], tint.map(v => v * 0.62), grey), hor = mix3([0.56, 0.67, 0.76], tint.map(v => v * 0.8), Math.max(grey, 0.15)); zen = zen.map(v => v * dim); hor = hor.map(v => v * dim);
    zen = mix3(zen, [0.1, 0.15, 0.34], golden * 0.75 * (1 - grey)); hor = mix3(hor, [0.62, 0.43, 0.36], golden * 0.8 * (1 - W.sand)); zen = mix3(zen, [0.0035, 0.006, 0.017], night); hor = mix3(hor, [0.046, 0.041, 0.045], night); if (W.sand > 0.01) { const s = [0.62, 0.44, 0.25].map(v => v * lerp(1, 0.12, night)); zen = mix3(zen, s.map(v => v * 0.85), W.sand); hor = mix3(hor, s, W.sand); }
    const fog = G.scene.fog, fc = new THREE.Color(...hor); fog.color.copy(fc); this.envLook = { zen, hor };
    const look = (m, d) => { const q = m.uniforms; q.uDir.value.copy(this.sunDir); q.uZen.value.setRGB(...zen); q.uHor.value.setRGB(...hor); q.uFogC.value.copy(fc); q.uSunC.value.copy(sunCol); q.uGlow.value = day * (1 - grey) * 0.95; q.uGold.value = golden * (1 - grey); q.uCloud.value = clamp(Math.max(W.cloud, W.sand), 0, 1); q.uLight.value = lerp(0.035, 1, day) * dim; q.uTime.value = G.clock.total; void d; };
    look(this.sky.material); void u;
    const qual = G.state.settings.viewDist || 1;
    fog.near = W.near * 0.12 * lerp(1, 0.6, night); fog.far = W.far * Math.max(0.75, qual) * lerp(1, 0.8, night);
    this.env.fogColor.copy(fc); cityU.uSun.value.copy(this.sunDir.y > 0 ? this.sunDir : this.moonLight.position).normalize(); cityU.uNight.value = night;
    // when foggy, show fog colour as background instead of sky
    this.sky.visible = W.far > 250; G.scene.background = this.sky.visible ? null : fc;
    // stars/moon
    this.starMat.opacity = night * (1 - W.cloud) * 0.34;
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
    G.renderer.toneMappingExposure = lerp(1.0, 0.6, day) * (1 + W.cloud * 0.12 + golden * 0.4);
    // env map refresh
    this.envTimer += dt;
    if (this.envTimer > 9) {
      this.envTimer = 0; look(this.envSky.material); { const z = this.envSky.material.uniforms.uZen.value, l = (z.r + z.g + z.b) / 3; z.lerp(new THREE.Color(l, l, l), 0.45); } const up = Math.max(0, this.sunDir.y), g = (4.5 * day * cloudDim * up + 1.1 * day) / Math.PI;
      this.envGround.material.color.setRGB(0.5 * g + 0.01, 0.43 * g + 0.009, 0.33 * g + 0.009); this.envCity.material.color.setRGB(1, 0.95, 0.88).multiplyScalar(g * 0.85 + 0.012);
      const old = this.envRT; this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.5, 2000); G.scene.environment = this.envRT.texture; if (old) old.dispose();
    }
    G.scene.environmentIntensity = lerp(0.9, 0.78, day);
    Object.assign(this.env, { night, day, golden, sunElev: this.sunDir.y, wind: W.wind, rain: W.rain, sand: W.sand, weather: this.weather, target: this.target });
    this.env.wet = clamp(this.env.wet + (W.rain > 0.3 ? dt * 0.02 : -dt * 0.005), 0, 1);
    cityU.uWet.value = this.env.wet;
    return this.env;
  }
}
