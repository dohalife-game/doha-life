// Sky, sun, day/night cycle, weather (haze, clouds, fog, rain, thunderstorms, sandstorms) and environment reflections
import * as THREE from 'three';
import { cityNoise, cityU } from './citymat.js';
import { SUN } from './config.js';
import { clamp, lerp, smoothstep, mulberry32 } from './util.js';

export const WEATHERS = {
  clear: { label: 'Clear', icon: '☀', near: 500, far: 5200, turb: 5, rain: 0, sand: 0, cloud: 0, wind: 0.6, storm: 0, tint: [0.78, 0.84, 0.9] },
  hazy: { label: 'Hazy', icon: '🌤', near: 220, far: 2600, turb: 12, rain: 0, sand: 0, cloud: 0.2, wind: 0.8, storm: 0, tint: [0.85, 0.83, 0.78] },
  cloudy: { label: 'Cloudy', icon: '☁', near: 260, far: 3000, turb: 10, rain: 0, sand: 0, cloud: 0.72, wind: 1.1, storm: 0, tint: [0.7, 0.74, 0.79] },
  fog: { label: 'Fog', icon: '🌫', near: 10, far: 320, turb: 14, rain: 0, sand: 0, cloud: 0.6, wind: 0.3, storm: 0, tint: [0.82, 0.84, 0.86] },
  rain: { label: 'Rain', icon: '🌧', near: 40, far: 900, turb: 18, rain: 0.75, sand: 0, cloud: 0.92, wind: 1.6, storm: 0, tint: [0.55, 0.6, 0.66] },
  storm: { label: 'Thunderstorm', icon: '⛈', near: 20, far: 560, turb: 22, rain: 1, sand: 0, cloud: 1, wind: 2.6, storm: 1, tint: [0.42, 0.46, 0.53] },
  sandstorm: { label: 'Sandstorm', icon: '🌪', near: 4, far: 170, turb: 20, rain: 0, sand: 1, cloud: 0.8, wind: 3.2, storm: 0, tint: [0.78, 0.6, 0.38] },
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

// rain, splashes and blowing sand move on the graphics card; they wrap around the camera so they never run out
const WRAP = 'vec3 wrap( vec3 p, vec3 box ) { return mod( p - uCam + box * 0.5, box ) - box * 0.5 + uCam; }';
function rainLines(fx) {
  const n = 7000, a = new Float32Array(n * 8), e = new Float32Array(n * 2), r = mulberry32(5); for (let i = 0; i < n; i++) { const q = [r() * 60, r() * 36, r() * 60, r()]; a.set(q, i * 8); a.set(q, i * 8 + 4); e[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 4)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { ...fx, uOp: { value: 0 }, uCol: { value: new THREE.Color() } },
    vertexShader: `uniform vec3 uCam; uniform vec2 uWind; uniform float uT; attribute vec4 a; attribute float e; varying float vA; ${WRAP}
      void main() { vec3 v = vec3( uWind.x, -11.0 - a.w * 3.0, uWind.y ), p = wrap( a.xyz + v * uT, vec3( 60.0, 36.0, 60.0 ) ) - v * 0.045 * e; vec4 mv = viewMatrix * vec4( p, 1.0 ); float d = length( mv.xyz );
        vA = smoothstep( 1.4, 3.5, d ) * ( 1.0 - smoothstep( 16.0, 29.0, d ) ) * mix( 1.0, 0.2, e ); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform vec3 uCol; uniform float uOp; varying float vA; void main() { gl_FragColor = vec4( uCol, uOp * vA ); }' });
  const o = new THREE.LineSegments(g, m); o.frustumCulled = false; o.userData.n = n; o.renderOrder = 5; return o;
}
function splashes(fx) {
  const n = 900, a = new Float32Array(n * 3), r = mulberry32(6); for (let i = 0; i < n; i++) a.set([r(), r(), r()], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { ...fx, uOp: { value: 0.4 }, uCol: { value: new THREE.Color() } },
    vertexShader: `uniform vec3 uCam; uniform float uT, uScale, uGround; varying float vL;
      void main() { float c = uT * 2.4 + position.z, k = floor( c ); vL = fract( c ); vec2 h = fract( sin( vec2( position.x * 91.7 + k * 3.1, position.y * 57.3 + k * 7.7 ) ) * 43758.5 ) - 0.5;
        vec3 p = vec3( uCam.x + h.x * 34.0, uGround + 0.07, uCam.z + h.y * 34.0 ); vec4 mv = viewMatrix * vec4( p, 1.0 ); gl_PointSize = clamp( ( 0.04 + vL * 0.13 ) * uScale / -mv.z, 1.0, 22.0 ); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform vec3 uCol; uniform float uOp; varying float vL; void main() { vec2 q = ( gl_PointCoord - 0.5 ) * vec2( 1.0, 3.2 ); float r = length( q ); float a = smoothstep( 0.5, 0.38, r ) * smoothstep( 0.2, 0.36, r ) * ( 1.0 - vL ) * step( abs( q.y ), 0.5 ); gl_FragColor = vec4( uCol, a * uOp ); }' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; return o;
}
function dust(fx, n, veil) {
  const a = new Float32Array(n * 4), r = mulberry32(veil ? 8 : 7); for (let i = 0; i < n; i++) a.set([r() * 80, r() * (veil ? 18 : 25), r() * 80, r()], i * 4);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { ...fx, uOp: { value: 0 }, uCol: { value: new THREE.Color() } },
    vertexShader: `uniform vec3 uCam; uniform vec2 uWind; uniform float uT, uScale; attribute vec4 a; varying float vA, vS; ${WRAP}
      void main() { vec3 p = wrap( a.xyz + vec3( uWind.x, sin( uT * 0.7 + a.w * 9.0 ) * 0.4, uWind.y + sin( uT * 0.5 + a.w * 20.0 ) * 2.0 ) * uT * ${veil ? '0.8' : '(0.8 + a.w * 0.4)'}, vec3( 80.0, ${veil ? '18.0' : '25.0'}, 80.0 ) ); p.y = max( p.y, uCam.y - ${veil ? '7.0' : '9.0'} );
        vec4 mv = viewMatrix * vec4( p, 1.0 ); float d = -mv.z; vS = a.w; vA = smoothstep( ${veil ? '2.0, 9.0' : '0.4, 1.4'}, d ) * ( 1.0 - smoothstep( 26.0, 38.0, d ) );
        gl_PointSize = clamp( ${veil ? '( 7.0 + a.w * 9.0 )' : '( 0.05 + a.w * 0.07 )'} * uScale / max( d, 0.1 ), 1.5, ${veil ? '900.0' : '12.0'} ); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uCol; uniform float uOp, uT; uniform sampler2D uNoise; varying float vA, vS;
      void main() { vec2 q = gl_PointCoord - 0.5; float r = length( q ); ${veil ? 'float a = smoothstep( 0.5, 0.05, r ) * smoothstep( 0.3, 0.75, texture2D( uNoise, q * 0.35 + vS * 3.7 + uT * 0.01 ).r ) * 0.34;' : 'float a = smoothstep( 0.5, 0.15, r ) * 0.9;'}
        gl_FragColor = vec4( uCol * ${veil ? '( 0.82 + vS * 0.1 )' : '( 1.18 + vS * 0.25 )'}, a * vA * uOp ); }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; return o;
}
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
    this.fx = { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2() }, uOp: { value: 0 }, uCol: { value: new THREE.Color() }, uScale: { value: 400 }, uGround: { value: 0.05 }, uNoise: { value: cityNoise() } };
    this.rain = rainLines(this.fx); scene.add(this.rain); this.splash = splashes(this.fx); scene.add(this.splash);
    this.sand = dust(this.fx, 5000, false); scene.add(this.sand); this.veil = dust(this.fx, 70, true); this.sand.add(this.veil);
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4.4, 6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide })); this.bolt.frustumCulled = false; this.bolt.visible = false; scene.add(this.bolt);
    this.flash = 0; this.strikes = []; this.boltT = 0; this.nextStrike = 6;

    this.weather = 'clear'; this.target = 'clear'; this.blend = 1;
    this.cur = { ...WEATHERS.clear };
    this.nextChange = 180;
    this.env = { night: 0, sunElev: 1, wind: 0.6, rain: 0, sand: 0, wet: 0, weather: 'clear', fogColor: new THREE.Color() };
    this.sunDir = new THREE.Vector3();
    this.lightning = 0;
  }

  strike(cam, a = Math.random() * 6.283, d = 500 + Math.random() * 1500) { // a jagged bolt with side branches, 500 m to 2 km away
    const x0 = cam.x + Math.cos(a) * d, z0 = cam.z + Math.sin(a) * d, top = 520 + Math.random() * 200, p = [], side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), w = 2.2 + d / 600;
    const seg = (x, y, z, X, Y, Z, k) => { const s = side.clone().multiplyScalar(w * k); p.push(x - s.x, y, z - s.z, x + s.x, y, z + s.z, X + s.x, Y, Z + s.z, x - s.x, y, z - s.z, X + s.x, Y, Z + s.z, X - s.x, Y, Z - s.z); };
    const run = (x, y, z, end, k, n) => { while (y > end && n-- > 0) { const X = x + (Math.random() - 0.5) * 60, Y = y - 25 - Math.random() * 30, Z = z + (Math.random() - 0.5) * 60; seg(x, y, z, X, Math.max(Y, end), Z, k); if (k > 0.6 && Math.random() < 0.22) run(X, Y, Z, Y - 80 - Math.random() * 120, k * 0.5, 6); x = X; y = Y; z = Z; } };
    run(x0, top, z0, 0, 1, 40); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.bolt.geometry.dispose(); this.bolt.geometry = g; this.bolt.visible = true; this.bolt.userData.k = clamp(1.4 - d / 1600, 0.35, 1.1); this.boltT = 0.32;
    this.strikes.push({ t: d / 340, d });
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
      else if (r < 0.44) w = 'clear'; else if (r < 0.62) w = 'hazy'; else if (r < 0.76) w = 'cloudy'; else if (r < 0.86) w = 'rain'; else if (r < 0.9) w = 'storm'; else if (r < 0.96) w = 'sandstorm'; else w = 'clear';
      this.setWeather(w);
      this.nextChange = 120 + Math.random() * 200;
    }
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 25);
      const T = WEATHERS[this.target];
      for (const k of ['near', 'far', 'turb', 'rain', 'sand', 'cloud', 'wind', 'storm']) this.cur[k] = lerp(this.cur[k], T[k], Math.min(1, dt * 0.15 + (this.blend >= 1 ? 1 : 0)));
      this.cur.tint = this.cur.tint.map((v, i) => lerp(v, T.tint[i], Math.min(1, dt * 0.15)));
      if (this.blend >= 1) { this.weather = this.target; }
    }
    const W = this.cur;
    // sun
    const { rise, set } = SUN;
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
    this.hemi.intensity = lerp(G.useComposer ? 0.3 : 0.55, 0.22, day) * (1 + W.cloud * 1.4);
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
    const tint = W.tint, mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), dim = lerp(1, 0.62, W.cloud * (W.rain > 0.2 ? 1 : 0.42)) * lerp(1, 0.72, W.storm) + this.flash * 0.9;
    let zen = mix3([0.072, 0.2, 0.5], tint.map(v => v * 0.62), grey), hor = mix3([0.56, 0.67, 0.76], tint.map(v => v * 0.8), Math.max(grey, 0.15)); zen = zen.map(v => v * dim); hor = hor.map(v => v * dim);
    zen = mix3(zen, [0.1, 0.15, 0.34], golden * 0.75 * (1 - grey)); hor = mix3(hor, [0.62, 0.43, 0.36], golden * 0.8 * (1 - W.sand)); zen = mix3(zen, [0.006, 0.011, 0.032], night); hor = mix3(hor, [0.072, 0.06, 0.066], night); /* a navy night with the glow of the city low over the horizon */
    { const blue = smoothstep(0.02, -0.06, this.sunDir.y) * smoothstep(-0.32, -0.14, this.sunDir.y) * (1 - grey); zen = mix3(zen, [0.02, 0.045, 0.13], blue * 0.85); hor = mix3(hor, [0.24, 0.17, 0.22], blue * 0.7); } // the blue hour after sunset and before dawn if (W.sand > 0.01) { const s = [0.62, 0.44, 0.25].map(v => v * lerp(1, 0.12, night)); zen = mix3(zen, s.map(v => v * 0.85), W.sand); hor = mix3(hor, s, W.sand); }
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
    const fx = this.fx, lit = lerp(0.08, 1, day) * dim; fx.uT.value = G.clock.total; fx.uCam.value.copy(cam); fx.uWind.value.set(W.wind * 1.6, W.wind * 0.6); fx.uScale.value = G.renderer.domElement.height / (2 * Math.tan(G.camera.fov * Math.PI / 360)); fx.uGround.value = G.focus.y || 0.05;
    this.rain.visible = this.splash.visible = W.rain > 0.02; if (this.rain.visible) { this.rain.geometry.setDrawRange(0, Math.round(this.rain.userData.n * Math.min(1, W.rain * 1.05)) * 2); this.splash.geometry.setDrawRange(0, Math.round(900 * W.rain)); this.splash.material.uniforms.uOp.value = 0.4; this.splash.material.uniforms.uCol.value.setRGB(0.75, 0.8, 0.86).multiplyScalar(lit * 1.1 + night * 0.3); this.rain.material.uniforms.uOp.value = W.rain * 0.5; this.rain.material.uniforms.uCol.value.setRGB(...hor).lerp(new THREE.Color(0.72, 0.76, 0.82), 0.5).multiplyScalar(lit * 1.3 + night * 0.25); }
    this.sand.visible = W.sand > 0.02; if (this.sand.visible) { for (const m of [this.sand.material, this.veil.material]) { m.uniforms.uOp.value = W.sand; m.uniforms.uCol.value.setRGB(0.78, 0.58, 0.36).multiplyScalar(lerp(0.12, 1, day)); } fx.uWind.value.set(14, 4); }
    // thunderstorms: real bolts far away, a flash over the city and thunder that arrives later the farther the strike
    this.nextStrike -= dt; if (W.storm > 0.5 && this.nextStrike <= 0 && G.mode !== 'inside') { this.nextStrike = 7 + Math.random() * 16; this.strike(cam); }
    if (this.boltT > 0) { this.boltT -= dt; const f = this.boltT > 0.18 || (this.boltT > 0.05 && this.boltT < 0.1) ? 1 : 0.15; this.bolt.material.opacity = f; this.flash = Math.max(this.flash, f * this.bolt.userData.k); if (this.boltT <= 0) this.bolt.visible = false; }
    for (const s of this.strikes) if ((s.t -= dt) <= 0) G.audio?.thunder(s.d); this.strikes = this.strikes.filter(s => s.t > 0);
    if (this.flash > 0.002) { this.hemi.intensity += this.flash * 1.8; this.flash *= Math.exp(-dt * 9); } else this.flash = 0;
    // exposure
    G.renderer.toneMappingExposure = lerp(G.useComposer ? 1.0 : 1.5, 0.6, day) * (1 + W.cloud * 0.12 + golden * 0.4);
    // env map refresh
    this.envTimer += dt;
    if (this.envTimer > 9 || Math.abs(minutes - (this.envAt ?? minutes)) > 25) { // at once after a jump in time (sleeping)
      this.envTimer = 0; this.envAt = minutes; look(this.envSky.material); { const z = this.envSky.material.uniforms.uZen.value, l = (z.r + z.g + z.b) / 3; z.lerp(new THREE.Color(l, l, l), 0.45); } const up = Math.max(0, this.sunDir.y), g = (4.5 * day * cloudDim * up + 1.1 * day) / Math.PI;
      this.envGround.material.color.setRGB(0.5 * g + 0.01, 0.43 * g + 0.009, 0.33 * g + 0.009); this.envCity.material.color.setRGB(1, 0.95, 0.88).multiplyScalar(g * 0.85 + 0.012);
      const old = this.envRT; this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.5, 2000); G.scene.environment = this.envRT.texture; if (old) old.dispose();
    }
    G.scene.environmentIntensity = lerp(0.9, 0.78, day);
    Object.assign(this.env, { night, day, golden, sunElev: this.sunDir.y, wind: W.wind, rain: W.rain, sand: W.sand, cloud: W.cloud, storm: W.storm, flash: this.flash, dark: Math.max(night, W.storm * 0.8, W.sand * 0.7, W.rain * 0.5, W.far < 400 ? 0.6 : 0), weather: this.weather, target: this.target });
    this.env.wet = clamp(this.env.wet + (W.rain > 0.3 ? dt * 0.02 : -dt * 0.005), 0, 1);
    cityU.uWet.value = this.env.wet;
    { const t = G.clock.total; cityU.uCloudSh.value.set(day * 0.6 * smoothstep(0.12, 0.4, W.cloud) * (1 - smoothstep(0.8, 0.97, W.cloud)) * (1 - W.sand), t * 0.0042, t * 0.0016); } // shadows of passing clouds
    return this.env;
  }
}
