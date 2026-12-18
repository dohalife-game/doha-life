// Colour grading, the last look of the picture: richer colour, gentle contrast, warm light with cool shade, a soft
// darkening at the corners. Golden hour turns warmer, the blue hour and the night cooler. Works on the finished picture.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { lerp } from './util.js';

const shader = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 0.18 }, uCon: { value: 0.22 }, uVig: { value: 0.22 }, uLow: { value: new THREE.Color() }, uHigh: { value: new THREE.Color() }, uAsp: { value: 1.6 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSat, uCon, uVig, uAsp; uniform vec3 uLow, uHigh; varying vec2 vUv;
    void main() {
      vec4 c = texture2D( tDiffuse, vUv ); vec3 x = clamp( c.rgb, 0.0, 1.0 );
      float l = dot( x, vec3( 0.2126, 0.7152, 0.0722 ) ), s = max( x.r, max( x.g, x.b ) ) - min( x.r, min( x.g, x.b ) );
      x = clamp( mix( vec3( l ), x, 1.0 + uSat * ( 1.0 - s ) ), 0.0, 1.0 ); // vibrance: dull colours gain more than bright ones
      x = mix( x, x * x * ( 3.0 - 2.0 * x ), uCon ); // soft S curve
      l = dot( x, vec3( 0.2126, 0.7152, 0.0722 ) );
      x += uLow * ( 1.0 - smoothstep( 0.0, 0.45, l ) ) + uHigh * smoothstep( 0.4, 1.0, l ); // shade and light tints
      vec2 d = ( vUv - 0.5 ) * vec2( uAsp, 1.0 ); x *= 1.0 - uVig * smoothstep( 0.45, 1.15, length( d ) );
      gl_FragColor = vec4( x, c.a );
    }`,
};

export class GradePass extends ShaderPass {
  constructor() { super(shader); }
  // env from sky.js: day, golden, night (0..1), cloud, sand, storm
  update(env, inside) {
    const u = this.uniforms, g = env.golden || 0, n = env.night || 0, grey = Math.max(env.cloud || 0, env.sand || 0);
    u.uAsp.value = innerWidth / innerHeight;
    if (inside) { u.uSat.value = 0.12; u.uCon.value = 0.16; u.uVig.value = 0.2; u.uLow.value.setRGB(0.004, 0.002, -0.004); u.uHigh.value.setRGB(0.012, 0.006, -0.008); return; }
    u.uSat.value = lerp(lerp(0.2, 0.3, g), 0.1, n) * (1 - grey * 0.5);
    u.uCon.value = lerp(lerp(0.26, 0.2, g), 0.12, n) * (1 - grey * 0.4);
    u.uVig.value = lerp(0.2, 0.3, n);
    // shade: a little teal by day, deep blue at night; light: sunny warmth, golden at sunset, sodium-lamp amber at night
    u.uLow.value.setRGB(lerp(lerp(-0.006, -0.002, g), -0.004, n), lerp(0.003, 0.002, n), lerp(lerp(0.01, 0.014, g), 0.02, n));
    u.uHigh.value.setRGB(lerp(lerp(0.016, 0.03, g), 0.02, n), lerp(lerp(0.008, 0.012, g), 0.008, n), lerp(lerp(-0.012, -0.03, g), -0.012, n));
  }
}
