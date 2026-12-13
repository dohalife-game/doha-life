// Wet streets. Every wet surface writes how much it mirrors into the alpha channel of the picture (see citymat.js).
// A screen-space pass then looks along the mirrored view ray for what the road reflects: shop signs, lit windows,
// headlights, buildings and people, with rain rings in the puddles. Street lamps are too small and too high for that,
// so each lamp also gets a long glittering streak on the road below it, drawn only where the road is wet.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { cityU } from './citymat.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const FRAG = `varying vec2 vUv; uniform sampler2D tColor, tDepth, uNoise; uniform mat4 uProj, uInvView; uniform vec3 uUp; uniform float uNear, uFar, uTime, uRain, uStr, uDebug;
  float viewZ( vec2 uv ) { float d = texture2D( tDepth, uv ).x * 2.0 - 1.0; return 2.0 * uNear * uFar / ( d * ( uFar - uNear ) - ( uFar + uNear ) ); }
  vec3 viewPos( vec2 uv, float z ) { return vec3( ( uv * 2.0 - 1.0 - vec2( uProj[2][0], uProj[2][1] ) ) * -z / vec2( uProj[0][0], uProj[1][1] ), z ); }
  vec2 toUv( vec3 p ) { vec4 c = uProj * vec4( p, 1.0 ); return c.xy / c.w * 0.5 + 0.5; }
  float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
  vec2 hash2( vec2 p ) { p = vec2( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ) ); return fract( sin( p ) * 43758.5453 ); }
  // expanding rings where raindrops hit a puddle
  vec2 ripples( vec2 w ) {
    vec2 n = vec2( 0.0 ); for ( int k = 0; k < 2; k++ ) { vec2 q = w * ( k == 0 ? 2.1 : 3.3 ) + float( k ) * 7.3, c = floor( q ), f = fract( q ) - 0.5;
      vec2 h = hash2( c ), o = ( h - 0.5 ) * 0.5; float life = fract( uTime * ( 0.9 + h.x * 0.6 ) + h.y ), r = length( f - o ), ring = r - life * 0.48;
      n += ( f - o ) / max( r, 1e-3 ) * sin( clamp( ring * 40.0, -3.1416, 3.1416 ) ) * smoothstep( 0.06, 0.0, abs( ring ) ) * ( 1.0 - life ) * ( 1.0 - life ); }
    return n * uRain; }
  void main() {
    vec4 base = texture2D( tColor, vUv ); float mir = 1.0 - base.a;
    if ( mir < 0.01 ) { gl_FragColor = vec4( base.rgb, 1.0 ); return; }
    float z = viewZ( vUv ); vec3 P = viewPos( vUv, z ), V = normalize( P ), wp = ( uInvView * vec4( P, 1.0 ) ).xyz;
    // damp asphalt mirrors blurred and stretched toward the viewer; deep puddles are sharp and ripple in the rain
    float deep = smoothstep( 0.45, 0.95, mir ), j = ign( gl_FragCoord.xy ), j2 = ign( gl_FragCoord.yx + 17.0 );
    vec3 fw = normalize( V - uUp * dot( V, uUp ) ), sd = cross( uUp, fw ); vec2 rp = ripples( wp.xz ) * deep;
    float sea = 1.0 - step( -0.6, wp.y ); vec2 wv = ( texture2D( uNoise, wp.xz * 0.045 + uTime * vec2( 0.012, 0.008 ) ).rg - 0.5 ) * sea * 0.16;
    vec3 N = normalize( uUp + fw * ( wv.x +  ( j - 0.5 ) * mix( 0.16, 0.012, deep ) + rp.y * 0.3 ) + sd * ( wv.y + ( j2 - 0.5 ) * mix( 0.035, 0.004, deep ) + rp.x * 0.3 ) );
    vec3 R = reflect( V, N ); float F = 0.03 + 0.97 * pow( 1.0 - clamp( dot( -V, N ), 0.0, 1.0 ), 5.0 );
    float t = 0.25 + j * 0.25, lt = 0.0, hit = 0.0; vec2 huv = vUv;
    for ( int i = 0; i < STEPS; i++ ) {
      vec3 Q = P + R * t; if ( Q.z > -uNear ) break; vec2 uv = toUv( Q ); if ( uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ) break;
      float dz = viewZ( uv ) - Q.z;
      if ( dz > 0.0 && dz < ( t - lt ) * 1.6 + 0.25 ) { // passed behind something: find the exact spot
        float a = lt, b = t; for ( int k = 0; k < 4; k++ ) { float m = ( a + b ) * 0.5; vec3 M = P + R * m; vec2 u2 = toUv( M ); if ( viewZ( u2 ) - M.z > 0.0 ) b = m; else a = m; }
        huv = toUv( P + R * b ); hit = 1.0; break; }
      lt = t; t = t * GROW + 0.06;
    }
    vec2 e = min( huv, 1.0 - huv ); float fade = hit * smoothstep( 0.0, 0.07, min( e.x, e.y ) ) * ( 1.0 - smoothstep( 160.0, 260.0, -z ) );
    vec3 refl = texture2D( tColor, huv ).rgb * vec3( 0.86, 0.9, 0.95 );
    float k = clamp( F * mir * uStr * fade, 0.0, 0.92 );
    if ( uDebug > 0.5 ) { gl_FragColor = vec4( hit, mir, fade, 1.0 ); return; }
    gl_FragColor = vec4( mix( base.rgb, refl, k ) + base.rgb * length( rp ) * 0.25 * deep, 1.0 );
  }`;

export class WetPass extends Pass {
  constructor(G, steps = 18) {
    super(); this.G = G; this.needsSwap = true; this.enabled = false;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, defines: { STEPS: steps, GROW: (1.38).toFixed(3) },
      uniforms: { tColor: { value: null }, tDepth: { value: null }, uNoise: cityU.uNoise, uProj: { value: new THREE.Matrix4() }, uInvView: { value: new THREE.Matrix4() }, uUp: { value: new THREE.Vector3() }, uNear: { value: 0.2 }, uFar: { value: 16000 }, uTime: { value: 0 }, uRain: { value: 0 }, uStr: { value: 1 }, uDebug: { value: 0 } } });
    this.quad = new FullScreenQuad(this.mat);
  }
  setSteps(n) { if (this.mat.defines.STEPS !== n) { this.mat.defines.STEPS = n; this.mat.defines.GROW = (n > 16 ? 1.38 : 1.5).toFixed(3); this.mat.needsUpdate = true; } }
  render(renderer, writeBuffer, readBuffer) {
    const C = this.G.camera, u = this.mat.uniforms; u.tColor.value = readBuffer.texture; u.tDepth.value = readBuffer.depthTexture; u.uProj.value.copy(C.projectionMatrix); u.uInvView.value.copy(C.matrixWorld);
    u.uUp.value.set(0, 1, 0).transformDirection(C.matrixWorldInverse); u.uNear.value = C.near; u.uFar.value = C.far; u.uTime.value = this.G.clock.total; u.uRain.value = this.G.env?.rain || 0;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer);
  }
}

// both picture buffers of the composer keep their depth, so the pass can read where things are
export function wetComposer(G, composer, renderPass) {
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) { rt.depthTexture = new THREE.DepthTexture(rt.width, rt.height); rt.depthTexture.type = THREE.UnsignedIntType; }
  const p = new WetPass(G); composer.insertPass(p, composer.passes.indexOf(renderPass) + 1); return p;
}

// mirrored lamp glow on the wet road: a tall soft streak that only shows where the ground is wet (dst alpha)
let glintMat = null;
export function lampGlint() {
  if (glintMat) return glintMat;
  glintMat = new THREE.ShaderMaterial({
    uniforms: { uOn: { value: 0 }, uCol: { value: new THREE.Color(1, 0.78, 0.5) } }, transparent: true, depthTest: false, depthWrite: false, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneMinusDstAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `uniform float uOn; varying vec2 vQ; varying float vF;
      void main() {
        vec4 L = modelMatrix * instanceMatrix * vec4( 0.0, 8.9, -2.1, 1.0 ), B = modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
        vec3 M = vec3( L.x, 2.0 * B.y - L.y, L.z ); vec4 mv = viewMatrix * vec4( M, 1.0 ); float d = -mv.z;
        vQ = position.xy * 2.0; vF = uOn * ( 1.0 - smoothstep( 120.0, 240.0, d ) ) * step( 2.0, d );
        mv.xy += position.xy * vec2( 0.9 + d * 0.012, 7.5 + d * 0.02 ); gl_Position = projectionMatrix * mv; if ( vF <= 0.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
      }`,
    fragmentShader: `uniform vec3 uCol; varying vec2 vQ; varying float vF;
      void main() { float x = vQ.x, y = vQ.y; float a = exp( -x * x * 9.0 ) * smoothstep( 1.0, 0.25, abs( y ) ) * ( 0.75 + 0.25 * sin( y * 37.0 + x * 5.0 ) );
        gl_FragColor = vec4( uCol * a * vF * 2.2, 1.0 ); }`,
  });
  return glintMat;
}
export const glintGeo = () => new THREE.PlaneGeometry(1, 1);
