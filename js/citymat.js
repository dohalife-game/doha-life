// City materials: natural colour variation for the ground, weathered walls, and building fronts whose windows are
// set back into the wall, reflect the sky and are lit one by one at night.
import * as THREE from 'three';
import { mulberry32 } from './util.js';

// one small repeating noise picture feeds every material, the clouds and the rain puddles
let noiseTex = null;
export function cityNoise() {
  if (noiseTex) return noiseTex;
  const S = 256, d = new Uint8Array(S * S * 4), ch = [[4, 8, 16, 32, 64], [8, 16, 32, 64], [32, 64, 128], [2, 4, 8]];
  ch.forEach((per, c) => {
    const acc = new Float32Array(S * S); let amp = 1, tot = 0;
    per.forEach((P, o) => {
      const r = mulberry32(17 + c * 31 + o * 7), g = Float32Array.from({ length: P * P }, () => r()), q = S / P;
      for (let j = 0; j < S; j++) { const y = j / q, y0 = Math.floor(y), fy = y - y0, v = fy * fy * (3 - 2 * fy), a = y0 % P * P, b = (y0 + 1) % P * P; for (let i = 0; i < S; i++) { const x = i / q, x0 = Math.floor(x), fx = x - x0, u = fx * fx * (3 - 2 * fx), k = x0 % P, l = (x0 + 1) % P; acc[j * S + i] += amp * ((g[a + k] * (1 - u) + g[a + l] * u) * (1 - v) + (g[b + k] * (1 - u) + g[b + l] * u) * v); } }
      tot += amp; amp *= 0.55;
    });
    let lo = 9, hi = -9; for (const v of acc) { if (v < lo) lo = v; if (v > hi) hi = v; } void tot; for (let k = 0; k < S * S; k++) d[k * 4 + c] = (acc[k] - lo) / (hi - lo) * 255;
  });
  noiseTex = new THREE.DataTexture(d, S, S); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.anisotropy = 4; noiseTex.needsUpdate = true; return noiseTex;
}
export const cityU = { uSun: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uNight: { value: 0 }, uWet: { value: 0 }, uFine: { value: 1 }, uMirror: { value: 0 }, uCloudSh: { value: new THREE.Vector3() }, get uNoise() { return noiseU; } };
const noiseU = { value: null };
const share = s => { noiseU.value = cityNoise(); for (const k of ['uSun', 'uNight', 'uWet', 'uFine', 'uMirror', 'uCloudSh']) s.uniforms[k] = cityU[k]; s.uniforms.uNoise = noiseU; };

// haze that builds up with distance instead of a white wall
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogD = max( vFogDepth - fogNear, 0.0 ) / ( fogFar - fogNear ), fogFactor = 1.0 - exp( - fogD * fogD * 3.4 - fogD * 0.42 );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`;

const worldPos = s => {
  s.vertexShader = 'varying vec3 vWP;\n' + s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
  vec4 cwp = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    cwp = instanceMatrix * cwp;
  #endif
  vWP = ( modelMatrix * cwp ).xyz;`);
  s.fragmentShader = 'varying vec3 vWP; uniform sampler2D uNoise; uniform vec3 uSun, uCloudSh; uniform float uNight, uWet, uFine, uMirror;\n' + s.fragmentShader
    // shadows of drifting clouds: soft patches a few hundred metres wide that dim only the sunlight (x: how strong, yz: drift)
    .replace('#include <aomap_fragment>', `if ( uCloudSh.x > 0.01 ) { vec2 cq = ( vWP.xz - uSun.xz / max( uSun.y, 0.25 ) * vWP.y ) * 0.0014 + uCloudSh.yz; float cn = texture2D( uNoise, cq ).r * 0.65 + texture2D( uNoise, cq * 2.7 + 0.37 ).g * 0.35, cs = 1.0 - uCloudSh.x * smoothstep( 0.46, 0.6, cn ); reflectedLight.directDiffuse *= cs; reflectedLight.directSpecular *= cs; }
    #include <aomap_fragment>`);
};

// ground, roads, paving: large soft patches so nothing looks tiled, and wet, reflecting surfaces in the rain
export function groundMat(m, k = 0.3, wet = 1, lawn = false) {
  m.onBeforeCompile = s => {
    share(s); worldPos(s);
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec4 gA = texture2D( uNoise, vWP.xz * 0.0031 ), gB = texture2D( uNoise, vWP.xz * 0.021 + gA.gr * 0.35 ); float gF = texture2D( uNoise, vWP.xz * 0.37 ).b;
      diffuseColor.rgb *= 1.0 + ( ( gA.r - 0.5 ) * 0.9 + ( gB.g - 0.5 ) * 0.8 + ( gF - 0.5 ) * 0.45 ) * ${k.toFixed(3)};
      ${lawn ? `// a watered lawn: soft mowing stripes, patches dried by the sun, small clumps
      float lSt = smoothstep( 0.35, 0.65, abs( fract( vWP.x * 0.11 + gA.g * 0.4 ) - 0.5 ) * 2.0 ), lDry = smoothstep( 0.56, 0.78, texture2D( uNoise, vWP.xz * 0.013 + 0.4 ).g ), lCl = texture2D( uNoise, vWP.xz * 1.3 + 0.2 ).r;
      diffuseColor.rgb *= mix( 0.95, 1.06, lSt ) * ( 0.86 + 0.28 * lCl ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.45, 1.18, 0.6 ), lDry * 0.55 );` : ''}
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.33 ) ) ) * vec3( 1.03, 1.0, 0.95 ), clamp( ( gB.r - 0.42 ) * 1.6, 0.0, 0.5 ) * ${k.toFixed(3)} );
      float pud = smoothstep( 0.5, 0.62, gB.r ) * uWet * ${wet.toFixed(2)}, damp = uWet * ${wet.toFixed(2)}; diffuseColor.rgb *= mix( 1.0, 0.5, damp );`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( roughnessFactor, mix( 0.34, 0.03, pud ), damp );')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize( mix( normal, nonPerturbedNormal, pud ) );')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = 1.0 - uMirror * clamp( damp * mix( 0.32, 1.0, pud ), 0.0, 0.98 ); // how much the wet ground mirrors, for wet.js');
  };
  m.customProgramCacheKey = () => 'ground' + k + wet + lawn; return m;
}
// plaster, stone and concrete: rain streaks, dust near the ground, soft shade where the wall meets the floor
export function wallMat(m, k = 1) {
  m.onBeforeCompile = s => {
    share(s); worldPos(s);
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 wq = vec2( vWP.x + vWP.z, vWP.y ); float wS = texture2D( uNoise, wq * vec2( 0.11, 0.013 ) ).r, wG = texture2D( uNoise, wq * 0.047 ).g, wF = texture2D( uNoise, wq * 0.83 ).b;
      diffuseColor.rgb *= mix( 1.0, ( 0.84 + 0.2 * wS ) * ( 0.88 + 0.2 * wG ) * ( 0.94 + 0.12 * wF ) * mix( 0.62, 1.0, smoothstep( -0.1, 1.3, vWP.y ) ), ${k.toFixed(2)} ) * ( 1.0 - uWet * 0.17 * ( 0.6 + 0.4 * wS ) );`);
  };
  m.customProgramCacheKey = () => 'wall' + k; return m;
}

// f comes from facades.js: { map, mask, tileW, tileH, cell, depth, spec, lit, cool, shop }
export function facadeMat(f) {
  const m = new THREE.MeshStandardMaterial({ map: f.map, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.9, metalness: 0, vertexColors: true });
  const own = { uMask: { value: f.mask }, uTile: { value: new THREE.Vector2(f.tileW, f.tileH) }, uCell: { value: new THREE.Vector2(...f.cell) }, uDepth: { value: f.depth }, uSpec: { value: new THREE.Vector3(...f.spec) }, uLit: { value: f.lit }, uCool: { value: f.cool } };
  m.onBeforeCompile = s => {
    share(s); Object.assign(s.uniforms, own); worldPos(s);
    s.vertexShader = 'varying vec3 vWN; varying vec2 vFM;\n' + s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      vWN = normal; vFM = uv;
      #ifdef USE_INSTANCING
        vFM = uv * vec2( abs( normal.x ) > 0.5 ? length( instanceMatrix[2].xyz ) : length( instanceMatrix[0].xyz ), length( instanceMatrix[1].xyz ) );
      #endif`);
    s.fragmentShader = `varying vec3 vWN; varying vec2 vFM; uniform sampler2D uMask; uniform vec2 uTile, uCell; uniform float uDepth, uLit, uCool; uniform vec3 uSpec;
      vec4 hash4( vec3 p ) { vec4 q = fract( vec4( p.xyzx ) * vec4( 0.1031, 0.1030, 0.0973, 0.1099 ) ); q += dot( q, q.wzxy + 33.33 ); return fract( ( q.xxyz + q.yzzw ) * q.zywx ); }\n` + s.fragmentShader
      .replace('#include <map_fragment>', `
      vec2 fUv = vFM / uTile, fdx = dFdx( fUv ), fdy = dFdy( fUv );
      vec3 wN = normalize( vWN ), wT = normalize( vec3( wN.z, 0.0, - wN.x ) + 1e-5 ), wV = cameraPosition - vWP; float fDist = length( wV ); wV /= fDist;
      float fNear = ( 1.0 - smoothstep( 60.0, 150.0, fDist ) ) * uFine, fOpen = step( 0.5, texture2D( uMask, fUv ).r );
      vec2 fOff = clamp( vec2( dot( wV, wT ), wV.y ) / max( dot( wV, wN ), 0.14 ), -3.0, 3.0 ) * uDepth * fNear * fOpen / uTile, uvB = fUv - fOff;
      vec4 mk = textureGrad( uMask, uvB, fdx, fdy ); vec3 fCol = textureGrad( map, uvB, fdx, fdy ).rgb;
      float fSide = fOpen * fNear * ( 1.0 - step( 0.5, mk.r ) ), fGl = 1.0 - smoothstep( 0.1, 0.35, mk.g ), fWin = fGl * step( 0.5, mk.r );
      // shade that the wall throws on the recessed glass
      float sN = dot( uSun, wN ), fLitS = 1.0; if ( sN > 0.02 ) fLitS = step( 0.5, textureGrad( uMask, uvB + clamp( vec2( dot( uSun, wT ), uSun.y ) / max( sN, 0.1 ), -4.0, 4.0 ) * uDepth / uTile, fdx, fdy ).r );
      float fShade = mix( 1.0, mix( 0.42, 1.0, fLitS ), fOpen * fNear ) * mix( 1.0, 0.6, fSide );
      vec2 fC = uvB * uTile / uCell, fId = floor( fC ), fIn = fract( fC ); float fSeed = floor( vColor.r * 811.0 ) + floor( vColor.b * 517.0 ) * 3.0; vec4 fH = hash4( vec3( fId, fSeed ) ); float fFloor = hash4( vec3( fId.y * 1.7, fSeed, 5.0 ) ).x;
      ${f.shop ? 'float fBlind = 0.0;' : `float fBlind = step( 0.38, fH.x ) * smoothstep( 0.0, 0.012, fIn.y - ( 1.0 - fH.y * 0.8 ) );
      vec3 fRoom = mix( vec3( 0.03, 0.038, 0.046 ) + 0.05 * fH.z * fIn.y, mix( vec3( 0.42, 0.39, 0.34 ), vec3( 0.2, 0.23, 0.26 ), fH.z ), fBlind * ${(f.blind ?? 1).toFixed(2)} ); fCol = mix( fCol, fRoom, fWin );`}
      // plaster grain, rain streaks, dust and contact shade on the solid parts
      float fX = dot( vWP, wT ), wS = texture2D( uNoise, vec2( fX * 0.13, vWP.y * 0.011 ) ).r, wG = texture2D( uNoise, vec2( fX, vWP.y ) * 0.041 ).g, wF = texture2D( uNoise, vec2( fX, vWP.y ) * 0.9 ).b;
      fCol *= mix( ( 0.83 + 0.22 * wS ) * ( 0.88 + 0.22 * wG ) * ( 0.94 + 0.12 * wF ), 1.0, fGl ) * mix( 0.58, 1.0, smoothstep( -0.2, 1.8, vWP.y ) ) * fShade * ( 1.0 - uWet * 0.15 * ( 1.0 - fGl ) * ( 0.6 + 0.4 * wS ) );
      diffuseColor.rgb *= fCol;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( max( mk.g, 0.3 ), mix( 0.045, 0.16, smoothstep( 80.0, 500.0, fDist ) ), fGl );')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize( normal + ( viewMatrix * vec4( wT * ( fH.x - 0.5 ) + vec3( 0.0, fH.w - 0.5, 0.0 ), 0.0 ) ).xyz * 0.026 * fGl );')
      .replace('#include <emissivemap_fragment>', `
      float fOn = step( 1.0 - uLit, fract( fH.w * 0.62 + fFloor * 0.38 + fSeed * 0.013 ) ); vec3 fLamp = mix( vec3( 1.0, 0.66, 0.34 ), vec3( 0.78, 0.9, 1.0 ), step( 1.0 - uCool, fH.y ) );
      // far away a window is smaller than a pixel: light whole groups of windows, at least a pixel big, so the lights stay still instead of flickering
      float fPix = max( length( fdx * uTile / uCell ), length( fdy * uTile / uCell ) ), fFar = smoothstep( 0.25, 0.7, fPix ), fG = exp2( floor( log2( max( fPix * 1.6, 1.0 ) ) ) );
      vec4 fGh = hash4( vec3( floor( fC / vec2( fG * 2.0, fG ) ), fSeed + fG ) );
      vec3 fAvg = mix( vec3( 1.0, 0.66, 0.34 ), vec3( 0.78, 0.9, 1.0 ), step( 1.0 - uCool, fGh.y ) ) * step( fGh.x, uLit ) * ( 0.16 + 0.2 * fGh.z );
      ${f.shop ? 'totalEmissiveRadiance *= textureGrad( map, uvB, fdx, fdy ).rgb * ( fWin * 1.5 + mk.b * 1.6 );' : 'totalEmissiveRadiance *= mix( fLamp * fWin * fOn * ( 0.25 + 0.75 * fH.z ) * ( 0.55 + 0.6 * fIn.y ) * mix( 1.0, 0.45, fBlind ), fAvg, fFar ) + textureGrad( map, uvB, fdx, fdy ).rgb * mk.b * 1.4;'}`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor = mix( material.specularColor, uSpec, fGl );');
  };
  m.customProgramCacheKey = () => 'facade' + (f.shop ? 1 : 0) + (f.blind ?? 1); return m;
}
