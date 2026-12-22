import * as THREE from 'three';

/** Shared look: sculpted color under one hard sun, a soft sky fill and a rim light. Colors are painted, not photographed. */
export const inkUniforms = {
  uInk: { value: new THREE.Color('#163c4a') },
  uSky: { value: new THREE.Color('#f3dfb4') },
  uGlow: { value: new THREE.Color('#ff7a3c') },
  uSun: { value: new THREE.Color('#fff0d0') },
  uFill: { value: new THREE.Color('#8fa8c8') },
  uBounce: { value: new THREE.Color('#7a6248') },
  uLight: { value: new THREE.Vector3(-0.52, 0.72, 0.46).normalize() },
  uRes: { value: new THREE.Vector2(1, 1) },
  uTime: { value: 0 },
  uCheer: { value: 0 },
  uRuckus: { value: 0 },
  uNoise: { value: null as THREE.Texture | null },
};

/** Tiling cloud noise in four octaves, one per channel. One fetch gives grain, clumps and stains. */
export function noiseTexture(): THREE.Texture {
  if (inkUniforms.uNoise.value) return inkUniforms.uNoise.value;
  const N = 256, d = new Uint8Array(N * N * 4); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  [64, 32, 16, 128].forEach((cells, ch) => {
    const g = Float32Array.from({ length: cells * cells }, rnd), step = N / cells, sm = (t: number) => t * t * (3 - 2 * t);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / step, fy = y / step, x0 = Math.floor(fx), y0 = Math.floor(fy), u = sm(fx - x0), v = sm(fy - y0), q = (a: number, b: number) => g[(b % cells) * cells + (a % cells)];
      d[(y * N + x) * 4 + ch] = 255 * ((q(x0, y0) * (1 - u) + q(x0 + 1, y0) * u) * (1 - v) + (q(x0, y0 + 1) * (1 - u) + q(x0 + 1, y0 + 1) * u) * v);
    }
  });
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return (inkUniforms.uNoise.value = t);
}

const vert = /* glsl */ `
attribute vec3 aCol; attribute float aTint;
#ifdef FIG
attribute vec3 iA; attribute vec3 iB; attribute vec3 iC;
#endif
#ifdef SKIN
attribute float aW; attribute vec4 iM0; attribute vec4 iM1; attribute vec4 iM2;
#endif
#ifdef CROWD
attribute vec4 iCrowd; attribute vec3 iA; uniform float uTime; uniform float uCheer;
#endif
#ifdef TEX
varying vec2 vUv;
#endif
#ifdef DIGITS
varying vec3 vDig; varying vec3 vCol2;
#endif
#ifdef SHADOW
uniform vec3 uLight;
#endif
varying vec3 vCol; varying vec3 vN; varying float vD; varying vec3 vW; varying vec3 vO; varying float vK;
void main() {
  vCol = aCol; vec3 p = position; mat4 im = mat4(1.0); vK = floor(aTint / 10.0 + 0.01); float tint = aTint - vK * 10.0;
  #ifdef USE_INSTANCING
  im = instanceMatrix;
  #endif
  #ifdef FIG
  if (tint > 2.5) vCol = iC * aCol; else if (tint > 1.5) vCol = iB * aCol; else if (tint > 0.5) vCol = iA * aCol;
  #endif
  #ifdef DIGITS
  vCol = iB; vCol2 = iA; vDig = vec3(iC.xy, tint > 0.5 ? iC.z : -1.0);
  #endif
  #ifdef CROWD
  if (tint > 0.5) vCol = iA;
  float hop = abs(sin(uTime * (5.0 + iCrowd.y * 3.0) + iCrowd.x * 6.28)) * (0.04 + uCheer * (0.3 + iCrowd.z * 0.5));
  p.y += hop; if (tint > 1.5) p.y += uCheer * 0.42;
  if (tint < 0.5) vCol = aCol * (0.45 + iCrowd.x * 0.7);
  #endif
  #ifdef TEX
  vUv = uv;
  #endif
  vO = position; vec4 w = modelMatrix * im * vec4(p, 1.0); vec3 wn = mat3(modelMatrix) * mat3(im) * normal;
  #ifdef SKIN
  vec4 p4 = vec4(p, 1.0); w.xyz = mix(w.xyz, vec3(dot(iM0, p4), dot(iM1, p4), dot(iM2, p4)), aW); wn = mix(wn, vec3(dot(iM0.xyz, normal), dot(iM1.xyz, normal), dot(iM2.xyz, normal)), aW);
  #endif
  #ifdef SHADOW
  w.xyz -= uLight * (max(w.y, 0.0) / uLight.y); w.y = 0.045;
  #endif
  vN = normalize(wn); vW = w.xyz; vec4 c = projectionMatrix * viewMatrix * w; vD = c.w; gl_Position = c;
}`;

const frag = /* glsl */ `
precision highp float;
uniform vec3 uInk, uSky, uLight, uGlow, uSun, uFill, uBounce; uniform float uRuckus, uFog; uniform sampler2D uNoise;
varying vec3 vCol; varying vec3 vN; varying float vD; varying vec3 vW; varying vec3 vO; varying float vK;
#ifdef TEX
uniform sampler2D uMap; varying vec2 vUv;
#endif
#ifdef DIGITS
varying vec3 vDig; varying vec3 vCol2;
vec4 glyph(float i, vec2 u) { if (u.x < 0.0 || u.x > 1.0 || i < 0.0) return vec4(0.0); return texture2D(uMap, vec2((mod(i, 5.0) + 0.16 + u.x * 0.68) / 5.0, 1.0 - (floor(i / 5.0) + 1.0 - u.y) / 4.0)); }
#endif
#if defined(FLAT) || defined(SHADOW)
uniform float uAlpha;
#endif
void main() {
  #ifdef SHADOW
  gl_FragColor = vec4(uInk * 0.32, uAlpha * (1.0 - clamp((vD - 90.0) / 160.0, 0.0, 0.5))); return;
  #endif
  vec3 base = vCol; float gloss = 0.0;
  #ifdef DIGITS
  vec4 t; if (vDig.z < -0.5) { bool two = vDig.x > 0.5; vec2 u = vec2((vUv.x - 0.5) / 0.74 + 0.5, vUv.y); t = two ? (u.x < 0.5 ? glyph(vDig.x, vec2(u.x * 2.0, u.y)) : glyph(vDig.y, vec2(u.x * 2.0 - 1.0, u.y))) : glyph(vDig.y, vec2(u.x * 2.0 - 0.5, u.y)); } else t = glyph(vDig.z, vUv);
  if (t.a < 0.5) discard; base = mix(vCol2 * 0.35, vCol, t.r);
  #elif defined(TEX)
  vec4 t = texture2D(uMap, vUv); if (t.a < 0.4) discard; base = t.rgb;
  #endif
  #ifdef FLAT
  gl_FragColor = vec4(base, uAlpha); return;
  #endif
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW); if (!gl_FrontFacing) N = -N;
  #ifdef FIG
  float nearK = 1.0 - smoothstep(16.0, 44.0, vD);
  if (vK > 0.5 && vK < 1.5) { // cloth creases
    float f = sin(vO.y * 34.0 + sin(vO.x * 19.0 + vO.z * 15.0) * 2.1) * 0.6 + sin(vO.y * 61.0 - vO.x * 41.0) * 0.4;
    N = normalize(N + vec3(sin(vO.x * 31.0 + vO.y * 17.0) * 0.1, f * 0.17, cos(vO.z * 29.0 + vO.y * 23.0) * 0.1) * nearK);
  } else if (vK > 1.5 && vK < 2.5) gloss = 0.16; else if (vK > 2.5) gloss = 0.6;
  #else
  vec4 n4 = texture2D(uNoise, vec2(vW.x + vW.z * 0.7, vW.y + vW.z * 0.31) * 0.045); base *= 0.9 + 0.2 * n4.b * (0.6 + 0.8 * n4.r);
  #endif
  float ndl = dot(N, uLight), sun = smoothstep(-0.12, 0.85, ndl), up = N.y * 0.5 + 0.5;
  vec3 amb = mix(uBounce, uFill, up) * 0.62;
  vec3 col = base * (amb + uSun * sun * 0.86);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.2);
  #ifdef FIG
  col += rim * (0.16 + 0.42 * up) * mix(uFill, uSun, 0.5) * (0.35 + 0.65 * base);
  col += uSun * gloss * pow(max(dot(N, normalize(uLight + V)), 0.0), vK > 2.5 ? 42.0 : 14.0);
  col *= 0.8 + 0.2 * smoothstep(0.0, 0.75, vW.y);
  #endif
  col = mix(col, uGlow * (0.4 + base), uRuckus * (0.1 * sun + 0.24 * rim));
  col = mix(col, uSky, clamp((vD - 70.0) / 340.0, 0.0, 0.62) * uFog);
  gl_FragColor = vec4(col, 1.0);
}`;

export interface PrintOpts { fig?: boolean; skin?: boolean; digits?: boolean; shadow?: number; crowd?: boolean; map?: THREE.Texture; flat?: number; fog?: number; overlay?: boolean; double?: boolean }

export function printMaterial(o: PrintOpts = {}): THREE.ShaderMaterial {
  noiseTexture(); const defines: Record<string, string> = {}, clear = o.shadow !== undefined || (o.flat !== undefined && o.flat < 1);
  if (o.fig) defines.FIG = ''; if (o.skin) defines.SKIN = ''; if (o.digits) defines.DIGITS = ''; if (o.shadow !== undefined) defines.SHADOW = ''; if (o.crowd) defines.CROWD = ''; if (o.map) defines.TEX = ''; if (o.flat !== undefined) defines.FLAT = '';
  const m = new THREE.ShaderMaterial({
    defines, vertexShader: vert, fragmentShader: frag,
    uniforms: { ...inkUniforms, uFog: { value: o.fog ?? 1 }, uMap: { value: o.map ?? null }, uAlpha: { value: o.shadow ?? o.flat ?? 1 } },
    side: o.double ? THREE.DoubleSide : THREE.FrontSide,
    transparent: clear || !!o.overlay, depthTest: !o.overlay, depthWrite: !o.overlay && !clear,
  });
  // Overlapping limbs would darken a cast shadow twice, so each pixel takes shadow once.
  if (o.shadow !== undefined) { m.stencilWrite = true; m.stencilRef = 1; m.stencilFunc = THREE.NotEqualStencilFunc; m.stencilZPass = THREE.ReplaceStencilOp; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
  return m;
}

/** Camera-facing puffs with soft edges: dust, steam, smoke and the ball's trail. iS is x, y, z, size. iT is color and opacity. */
export function softMaterial(add = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...inkUniforms }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'attribute vec4 iS; attribute vec4 iT; varying vec4 vT; varying vec2 vQ; varying vec2 vR; void main(){ vT = iT; vQ = position.xy * 2.0; vR = iS.xz; vec4 c = viewMatrix * vec4(iS.xyz, 1.0); c.xy += position.xy * iS.w; gl_Position = projectionMatrix * c; }',
    fragmentShader: 'precision highp float; uniform sampler2D uNoise; varying vec4 vT; varying vec2 vQ; varying vec2 vR; void main(){ float r = length(vQ), n = texture2D(uNoise, vQ * 0.09 + vR * 0.13).b; float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.55) * vT.a; if (a < 0.01) discard; gl_FragColor = vec4(vT.rgb * (0.86 + n * 0.28), a); }',
  });
}

// ---------------------------------------------------------------- geometry building
export const col = (c: string | THREE.Color) => (typeof c === 'string' ? new THREE.Color(c) : c);

/** Gathers simple solids into one mesh with per-vertex color and tint channel. */
export class Builder {
  pos: number[] = []; nor: number[] = []; colr: number[] = []; tint: number[] = []; uv: number[] = [];
  add(g: THREE.BufferGeometry, m: THREE.Matrix4 | null, c: string | THREE.Color, tint = 0): this {
    const n = g.index ? g.toNonIndexed() : g, k = col(c), nm = new THREE.Matrix3(), v = new THREE.Vector3();
    if (m) nm.getNormalMatrix(m);
    const p = n.getAttribute('position'), q = n.getAttribute('normal'), u = n.getAttribute('uv'), flip = m ? m.determinant() < 0 : false;
    for (let i = 0; i < p.count; i++) {
      const j = flip ? i - (i % 3) + [0, 2, 1][i % 3] : i;
      v.fromBufferAttribute(p, j); if (m) v.applyMatrix4(m); this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(q, j); if (m) v.applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      this.colr.push(k.r, k.g, k.b); this.tint.push(tint); if (u) this.uv.push(u.getX(j), u.getY(j)); else this.uv.push(0, 0);
    }
    return this;
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: string, ry = 0, rx = 0, rz = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)), c);
  }
  cyl(x: number, y: number, z: number, r1: number, r2: number, h: number, c: string, seg = 10, rx = 0, rz = 0) {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1)), c);
  }
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, c: string, tint = 0, seg = 10) {
    return this.add(new THREE.SphereGeometry(1, seg, Math.max(5, seg - 3)), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(rx, ry, rz)), c, tint);
  }
  quad(a: number[], b: number[], c: number[], d: number[], color: string) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.computeVertexNormals();
    return this.add(g, null, color);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.colr, 3)); g.setAttribute('aTint', new THREE.Float32BufferAttribute(this.tint, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}

/** A rounded brick: smooth normals everywhere, so key-lines stay closed. */
export function chunk(w: number, h: number, d: number, round = 0.45, seg = 12): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, seg, Math.max(6, Math.round(seg * 0.7))), p = g.getAttribute('position'), n = g.getAttribute('normal');
  const f = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), round);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = f(x), b = f(y), c = f(z);
    p.setXYZ(i, a * w / 2, b * h / 2, c * d / 2);
    const e = 2 / round - 1, q = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), e), nx = q(a) / w, ny = q(b) / h, nz = q(c) / d, l = Math.hypot(nx, ny, nz) || 1;
    n.setXYZ(i, nx / l, ny / l, nz / l);
  }
  return g;
}
export const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
