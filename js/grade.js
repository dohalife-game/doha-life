// The camera look, applied to the finished picture: colour grading (richer colour, gentle contrast, warm light with
// cool shade, darker corners), sun rays through gaps in buildings and trees, a soft lens flare, a faint colour fringe
// at the edges of the lens, and blur at the edges of the screen when driving fast.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { lerp, clamp, smoothstep } from './util.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
const sun = { uSun: { value: new THREE.Vector2(0.5, 0.5) }, uAsp: { value: 1.6 } };

const shader = {
  uniforms: { tDiffuse: { value: null }, tShaft: { value: null }, tMask: { value: null }, uSat: { value: 0.18 }, uCon: { value: 0.22 }, uVig: { value: 0.22 }, uLow: { value: new THREE.Color() }, uHigh: { value: new THREE.Color() }, uAsp: sun.uAsp, uSun: sun.uSun, uShaftC: { value: new THREE.Color(0, 0, 0) }, uFlare: { value: 0 }, uBlur: { value: 0 }, uCA: { value: 0.008 } },
  vertexShader: VERT,
  fragmentShader: `uniform sampler2D tDiffuse, tShaft, tMask; uniform float uSat, uCon, uVig, uAsp, uFlare, uBlur, uCA; uniform vec3 uLow, uHigh, uShaftC; uniform vec2 uSun; varying vec2 vUv;
    void main() {
      vec2 d = vUv - 0.5; float e = dot( d, d ); vec4 c = texture2D( tDiffuse, vUv ); vec3 x = c.rgb;
      if ( uBlur > 0.0005 ) { // speed: the edges of the screen smear towards the middle
        vec2 s = d * uBlur * smoothstep( 0.08, 0.5, length( d ) ); for ( int i = 1; i < 8; i++ ) x += texture2D( tDiffuse, vUv - s * float( i ) / 7.0 ).rgb; x /= 8.0;
      } else { x.r = texture2D( tDiffuse, vUv - d * uCA * e ).r; x.b = texture2D( tDiffuse, vUv + d * uCA * e ).b; } // lens colour fringe, only near the edges
      x += uShaftC * texture2D( tShaft, vUv ).r; // sun rays
      if ( uFlare > 0.001 ) { // lens flare: how much of the sun is clear sky, then ghosts on the line through the middle, a streak and a halo
        float v = 0.0; for ( int i = 0; i < 5; i++ ) { float a = float( i ) * 1.2566; v += texture2D( tMask, uSun + vec2( cos( a ), sin( a ) ) * 0.006 * vec2( 1.0 / uAsp, 1.0 ) ).g; } v *= 0.2;
        vec2 ax = vec2( 0.5 ) - uSun, q = ( vUv - uSun ) * vec2( uAsp, 1.0 ); vec3 fl = vec3( 1.0, 0.86, 0.62 ) * ( exp( - abs( q.y ) * 260.0 ) * exp( - abs( q.x ) * 4.0 ) * 0.5 + exp( - length( q ) * 10.0 ) * 0.22 );
        for ( int i = 0; i < 5; i++ ) { float f = float( i ), t = 0.42 + f * 0.36, r = 0.03 + 0.035 * fract( f * 0.618 + 0.3 ) * ( 1.0 + f * 0.5 ); vec2 p = uSun + ax * 2.0 * t; float l = length( ( vUv - p ) * vec2( uAsp, 1.0 ) );
          vec3 g = 0.5 + 0.5 * cos( 6.2832 * ( f * 0.23 + vec3( 0.0, 0.33, 0.67 ) ) ); fl += g * ( smoothstep( r, r * 0.55, l ) * 0.05 + smoothstep( r * 1.04, r, l ) * smoothstep( r * 0.86, r, l ) * 0.06 ); }
        x += fl * uFlare * v;
      }
      x = clamp( x, 0.0, 1.0 ); float l = dot( x, vec3( 0.2126, 0.7152, 0.0722 ) ), s = max( x.r, max( x.g, x.b ) ) - min( x.r, min( x.g, x.b ) );
      x = clamp( mix( vec3( l ), x, 1.0 + uSat * ( 1.0 - s ) ), 0.0, 1.0 ); // vibrance: dull colours gain more than bright ones
      x = mix( x, x * x * ( 3.0 - 2.0 * x ), uCon ); // soft S curve
      l = dot( x, vec3( 0.2126, 0.7152, 0.0722 ) );
      x += uLow * ( 1.0 - smoothstep( 0.0, 0.45, l ) ) + uHigh * smoothstep( 0.4, 1.0, l ); // shade and light tints
      x *= 1.0 - uVig * smoothstep( 0.45, 1.15, length( d * vec2( uAsp, 1.0 ) ) );
      gl_FragColor = vec4( x, c.a );
    }`,
};

// sun rays: right after the city is drawn, the open sky around the sun is marked on a small picture (from the depth of
// the frame), then smeared away from the sun, so buildings, palms and trees cut it into rays
const MASK = `uniform sampler2D tDepth; uniform vec2 uSun; uniform float uAsp; varying vec2 vUv;
  void main() { float sky = step( 0.999999, texture2D( tDepth, vUv ).x ); vec2 q = ( vUv - uSun ) * vec2( uAsp, 1.0 ); gl_FragColor = vec4( sky * pow( max( 0.0, 1.0 - length( q ) / 0.7 ), 2.0 ), sky, 0.0, 1.0 ); }`;
const RAYS = `uniform sampler2D tMask; uniform vec2 uSun; varying vec2 vUv;
  void main() { vec2 dl = ( vUv - uSun ) * ( 0.9 / 48.0 ), t = vUv; float il = 1.0, a = 0.0; for ( int i = 0; i < 48; i++ ) { t -= dl; a += texture2D( tMask, t ).r * il; il *= 0.962; } gl_FragColor = vec4( a / 48.0 * 2.4, 0.0, 0.0, 1.0 ); }`;

export class GradePass extends ShaderPass {
  constructor() { super(shader); this.rays = 0; }
  // watch the frame right after the city is drawn, while its depth is still there
  watch(G, renderPass) {
    const opt = { type: THREE.HalfFloatType, depthBuffer: false }, mask = this.maskRT = new THREE.WebGLRenderTarget(4, 4, opt), rays = this.raysRT = new THREE.WebGLRenderTarget(4, 4, opt);
    const qm = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tDepth: { value: null }, ...sun }, vertexShader: VERT, fragmentShader: MASK, depthTest: false, depthWrite: false }));
    const qr = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tMask: { value: mask.texture }, uSun: sun.uSun }, vertexShader: VERT, fragmentShader: RAYS, depthTest: false, depthWrite: false }));
    this.uniforms.tShaft.value = rays.texture; this.uniforms.tMask.value = mask.texture; const size = new THREE.Vector2();
    const draw = renderPass.render.bind(renderPass);
    renderPass.render = (r, wb, rb, ...a) => {
      draw(r, wb, rb, ...a); if (!this.enabled || !rb.depthTexture || !(this.rays > 0.002 || this.uniforms.uFlare.value > 0.001)) return;
      r.getDrawingBufferSize(size); const w = Math.max(4, size.x >> 2), h = Math.max(4, size.y >> 2); if (mask.width !== w || mask.height !== h) { mask.setSize(w, h); rays.setSize(w, h); }
      qm.material.uniforms.tDepth.value = rb.depthTexture; const old = r.getRenderTarget(); r.setRenderTarget(mask); qm.render(r); if (this.rays > 0.002) { r.setRenderTarget(rays); qr.render(r); } r.setRenderTarget(old);
    };
  }
  update(G) {
    const u = this.uniforms, env = G.env, inside = G.mode === 'inside', g = env.golden || 0, n = env.night || 0, grey = Math.max(env.cloud || 0, env.sand || 0);
    u.uAsp.value = innerWidth / innerHeight;
    // the sun on screen: rays and flare only when the camera faces it and the sky is clear enough
    const S = G.sky, cam = G.camera, dir = S.sunDir, fwd = cam.getWorldDirection(_f), face = fwd.dot(dir), p = _p.copy(dir).multiplyScalar(1000).add(cam.position).project(cam), sx = p.x * 0.5 + 0.5, sy = p.y * 0.5 + 0.5;
    const onScreen = face > 0 ? (1 - smoothstep(0, 0.35, Math.max(-sx, sx - 1, 0))) * (1 - smoothstep(0, 0.35, Math.max(-sy, sy - 1, 0))) : 0, clear = (1 - grey * 0.9) * (1 - (env.rain || 0)) * (1 - (env.sand || 0)), day = env.day ?? 1;
    u.uSun.value.set(sx, sy);
    this.rays = inside ? 0 : day * lerp(0.4, 1, g) * clear * onScreen * smoothstep(0, 0.25, face);
    u.uShaftC.value.copy(S.sun.color).multiplyScalar(0.32 * this.rays);
    u.uFlare.value = inside ? 0 : day * clear * onScreen * smoothstep(0.2, 0.5, face) * 0.9;
    const v = G.player?.vehicle, sp = v && G.player.state === 'drive' ? Math.abs(v.speed) : 0; u.uBlur.value = inside ? 0 : clamp((sp - 16) / 30, 0, 1) * 0.045;
    if (inside) { u.uSat.value = 0.12; u.uCon.value = 0.16; u.uVig.value = 0.2; u.uLow.value.setRGB(0.004, 0.002, -0.004); u.uHigh.value.setRGB(0.012, 0.006, -0.008); return; }
    u.uSat.value = lerp(lerp(0.2, 0.3, g), 0.1, n) * (1 - grey * 0.5);
    u.uCon.value = lerp(lerp(0.26, 0.2, g), 0.12, n) * (1 - grey * 0.4);
    u.uVig.value = lerp(0.2, 0.3, n);
    // shade: a little teal by day, deep blue at night; light: sunny warmth, golden at sunset, sodium-lamp amber at night
    u.uLow.value.setRGB(lerp(lerp(-0.006, -0.002, g), -0.004, n), lerp(0.003, 0.002, n), lerp(lerp(0.01, 0.014, g), 0.02, n));
    u.uHigh.value.setRGB(lerp(lerp(0.016, 0.03, g), 0.02, n), lerp(lerp(0.008, 0.012, g), 0.008, n), lerp(lerp(-0.012, -0.03, g), -0.012, n));
  }
}
const _f = new THREE.Vector3(), _p = new THREE.Vector3();
