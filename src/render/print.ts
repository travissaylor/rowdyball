import * as THREE from 'three';

/** Shared "screen print" look: flat ink, halftone shade dots, dark key-line. Colors are used exactly as given. */
export const inkUniforms = {
  uInk: { value: new THREE.Color('#163c4a') },
  uSky: { value: new THREE.Color('#f3dfb4') },
  uGlow: { value: new THREE.Color('#ff7a3c') },
  uLight: { value: new THREE.Vector3(-0.45, 0.8, 0.4).normalize() },
  uCell: { value: 6 },
  uRes: { value: new THREE.Vector2(1, 1) },
  uTime: { value: 0 },
  uCheer: { value: 0 },
  uRuckus: { value: 0 },
  uLine: { value: 2 },
};

const vert = /* glsl */ `
attribute vec3 aCol; attribute float aTint;
#ifdef FIG
attribute vec3 iA; attribute vec3 iB; attribute vec3 iC;
#endif
#ifdef CROWD
attribute vec4 iCrowd; attribute vec3 iA; uniform float uTime; uniform float uCheer;
#endif
#ifdef TEX
varying vec2 vUv;
#endif
uniform vec2 uRes; uniform float uLine;
varying vec3 vCol; varying vec3 vN; varying float vD;
void main() {
  vCol = aCol; vec3 p = position; mat4 im = mat4(1.0);
  #ifdef USE_INSTANCING
  im = instanceMatrix;
  #endif
  #ifdef FIG
  if (aTint > 2.5) vCol = iC * aCol; else if (aTint > 1.5) vCol = iB * aCol; else if (aTint > 0.5) vCol = iA * aCol;
  #endif
  #ifdef CROWD
  if (aTint > 0.5) vCol = iA;
  float hop = abs(sin(uTime * (5.0 + iCrowd.y * 3.0) + iCrowd.x * 6.28)) * (0.06 + uCheer * (0.35 + iCrowd.z * 0.6));
  p.y += hop; if (aTint > 1.5) p.y += uCheer * 0.45;
  #endif
  #ifdef TEX
  vUv = uv;
  #endif
  vec4 w = modelMatrix * im * vec4(p, 1.0);
  vN = normalize(mat3(modelMatrix) * mat3(im) * normal);
  vec4 c = projectionMatrix * viewMatrix * w;
  #ifdef OUTLINE
  vec2 n2 = (projectionMatrix * viewMatrix * vec4(vN, 0.0)).xy; float l = length(n2);
  if (l > 0.0001) c.xy += n2 / l * uLine * 2.0 / uRes * c.w;
  #endif
  vD = c.w; gl_Position = c;
}`;

const frag = /* glsl */ `
precision highp float;
uniform vec3 uInk, uSky, uLight, uGlow; uniform float uCell, uRuckus, uFog;
varying vec3 vCol; varying vec3 vN; varying float vD;
#ifdef TEX
uniform sampler2D uMap; varying vec2 vUv;
#endif
#ifdef FLAT
uniform float uAlpha;
#endif
float dots(vec2 f) { vec2 g = mat2(0.7071, 0.7071, -0.7071, 0.7071) * f / uCell; return length(fract(g) - 0.5); }
void main() {
  #ifdef OUTLINE
  gl_FragColor = vec4(mix(uInk, uSky, clamp((vD - 70.0) / 320.0, 0.0, 0.55) * uFog), 1.0); return;
  #endif
  vec3 base = vCol;
  #ifdef TEX
  vec4 t = texture2D(uMap, vUv); if (t.a < 0.4) discard; base = t.rgb;
  #endif
  #ifdef FLAT
  gl_FragColor = vec4(base, uAlpha); return;
  #endif
  float lit = dot(normalize(vN), uLight) * 0.5 + 0.5;
  float r = mix(0.0, 0.78, smoothstep(0.66, 0.24, lit));
  float aa = 0.9 / uCell;
  float m = smoothstep(r + aa, r - aa, dots(gl_FragCoord.xy)) * step(0.02, r);
  vec3 shade = mix(base * 0.62, uInk, 0.38);
  vec3 col = mix(base, shade, m);
  col = mix(col, uGlow, uRuckus * 0.16 * smoothstep(0.5, 0.95, lit));
  col = mix(col, uSky, clamp((vD - 60.0) / 300.0, 0.0, 0.5) * uFog);
  gl_FragColor = vec4(col, 1.0);
}`;

export interface PrintOpts { fig?: boolean; crowd?: boolean; outline?: boolean; map?: THREE.Texture; flat?: number; fog?: number; overlay?: boolean; double?: boolean }

export function printMaterial(o: PrintOpts = {}): THREE.ShaderMaterial {
  const defines: Record<string, string> = {};
  if (o.fig) defines.FIG = ''; if (o.crowd) defines.CROWD = ''; if (o.outline) defines.OUTLINE = ''; if (o.map) defines.TEX = ''; if (o.flat !== undefined) defines.FLAT = '';
  return new THREE.ShaderMaterial({
    defines, vertexShader: vert, fragmentShader: frag,
    uniforms: { ...inkUniforms, uFog: { value: o.fog ?? 1 }, uMap: { value: o.map ?? null }, uAlpha: { value: o.flat ?? 1 } },
    side: o.outline ? THREE.BackSide : o.double ? THREE.DoubleSide : THREE.FrontSide,
    transparent: o.flat !== undefined && o.flat < 1 || !!o.overlay, depthTest: !o.overlay, depthWrite: !o.overlay && !(o.flat !== undefined && o.flat < 1),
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
