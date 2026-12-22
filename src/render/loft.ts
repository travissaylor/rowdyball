import * as THREE from 'three';
import { col } from './print';

/** One cross-section of a body part: a height, a center, and radii to the side, front and back. e is squareness (2 = round). */
export interface Sec { y: number; x?: number; z?: number; rx: number; rf: number; rb?: number; e?: number }
/** Paint for a patch of surface. t is the tint slot (0 fixed, 1 to 3 per player), k the finish: 0 matte, 1 cloth, 2 skin, 3 polished. */
export interface Paint { c?: string; t?: number; k?: number }
const code = (p: Paint) => (p.t ?? 0) + 10 * (p.k ?? 0);

/** Slope-limited curve through the sections, so hems stay crisp and muscles never overshoot. */
function sample(s: Sec[], sub: number): Required<Sec>[] {
  const f = s.map((q) => ({ y: q.y, x: q.x ?? 0, z: q.z ?? 0, rx: q.rx, rf: q.rf, rb: q.rb ?? q.rf, e: q.e ?? 2.2 })), K = ['x', 'z', 'rx', 'rf', 'rb', 'e'] as const, n = f.length;
  const tan = K.map((k) => f.map((_, i) => {
    if (i === 0 || i === n - 1) return 0; const a = (f[i][k] - f[i - 1][k]) / (f[i].y - f[i - 1].y || 1e-6), b = (f[i + 1][k] - f[i][k]) / (f[i + 1].y - f[i].y || 1e-6); return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }));
  const out: Required<Sec>[] = [];
  for (let i = 0; i < n - 1; i++) {
    const h = f[i + 1].y - f[i].y, m = Math.abs(h) < 0.02 ? 1 : sub;
    for (let j = 0; j < m; j++) {
      const t = j / m, t2 = t * t, t3 = t2 * t, o = { y: f[i].y + h * t } as Required<Sec>;
      K.forEach((k, q) => { o[k] = (2 * t3 - 3 * t2 + 1) * f[i][k] + (t3 - 2 * t2 + t) * h * tan[q][i] + (-2 * t3 + 3 * t2) * f[i + 1][k] + (t3 - t2) * h * tan[q][i + 1]; });
      out.push(o);
    }
  }
  out.push(f[n - 1]); return out;
}

/** Collects body-part surfaces with color, tint, finish and bone weight per vertex. */
export class Sculpt {
  private pos: number[] = []; private nor: number[] = []; private colr: number[] = []; private tint: number[] = []; private wt: number[] = []; private uv: number[] = [];

  /** Any solid, placed by a matrix. */
  add(g: THREE.BufferGeometry, m: THREE.Matrix4 | null, p: Paint, w = 0): this {
    const n = g.index ? g.toNonIndexed() : g, k = col(p.c ?? '#ffffff'), nm = new THREE.Matrix3(), v = new THREE.Vector3(), P = n.getAttribute('position'), N = n.getAttribute('normal'), U = n.getAttribute('uv'), flip = !!m && m.determinant() < 0; if (m) nm.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      const j = flip ? i - (i % 3) + [0, 2, 1][i % 3] : i;
      v.fromBufferAttribute(P, j); if (m) v.applyMatrix4(m); this.pos.push(v.x, v.y, v.z); v.fromBufferAttribute(N, j); if (m) v.applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      this.colr.push(k.r, k.g, k.b); this.tint.push(code(p)); this.wt.push(w); this.uv.push(U ? U.getX(j) : 0, U ? U.getY(j) : 0);
    }
    return this;
  }

  /**
   * Skins a smooth tube over the sections. paint is asked once per patch, so color edges stay sharp.
   * shape can push the surface in or out at an angle (0 = front, + = left side). arc limits the tube to a shell.
   */
  loft(secs: Sec[], o: { seg?: number; sub?: number; paint: Paint | ((y: number, a: number) => Paint); weight?: (y: number) => number; shape?: (y: number, a: number) => number; arc?: [number, number]; m?: THREE.Matrix4 }): this {
    const seg = o.seg ?? 16, S = sample(secs, o.sub ?? 3), full = !o.arc, [a0, a1] = o.arc ?? [0, Math.PI * 2], cols = seg + 1, V: THREE.Vector3[] = [], angle = (i: number) => a0 + ((a1 - a0) * i) / seg;
    for (const s of S) for (let i = 0; i < cols; i++) {
      const a = angle(full ? i % seg : i), c = Math.cos(a), n = Math.sin(a), pw = 2 / s.e, k = 1 + (o.shape?.(s.y, a > Math.PI ? a - Math.PI * 2 : a) ?? 0), cx = Math.sign(n) * Math.pow(Math.abs(n), pw), cz = Math.sign(c) * Math.pow(Math.abs(c), pw);
      const v = new THREE.Vector3(s.x + cx * s.rx * k, s.y, s.z + cz * (cz > 0 ? s.rf : s.rb) * k); if (o.m) v.applyMatrix4(o.m); V.push(v);
    }
    const N = V.map(() => new THREE.Vector3()), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), f = new THREE.Vector3(), id = (r: number, i: number) => r * cols + i;
    for (let r = 0; r < S.length - 1; r++) for (let i = 0; i < seg; i++) {
      const A = id(r, i), B = id(r, i + 1), C = id(r + 1, i + 1), D = id(r + 1, i); f.crossVectors(e1.subVectors(V[C], V[A]), e2.subVectors(V[D], V[B])); for (const q of [A, B, C, D]) N[q].add(f);
    }
    if (full) for (let r = 0; r < S.length; r++) { const a = id(r, 0), b = id(r, seg); N[a].add(N[b]); N[b].copy(N[a]); }
    // Pick the winding that faces outward from the tube's own axis.
    let out = 0; for (let r = 0; r < S.length; r++) { const mid = new THREE.Vector3(S[r].x, S[r].y, S[r].z); if (o.m) mid.applyMatrix4(o.m); for (let i = 0; i < seg; i++) out += N[id(r, i)].dot(e1.subVectors(V[id(r, i)], mid)); }
    const sgn = out < 0 ? -1 : 1; for (const n of N) n.multiplyScalar(sgn).normalize();
    const put = (v: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, t: number, w: number, u: number, vv: number) => { this.pos.push(v.x, v.y, v.z); this.nor.push(n.x, n.y, n.z); this.colr.push(c.r, c.g, c.b); this.tint.push(t); this.wt.push(w); this.uv.push(u, vv); };
    const paint = (y: number, a: number) => (typeof o.paint === 'function' ? o.paint(y, a > Math.PI ? a - Math.PI * 2 : a) : o.paint), W = (y: number) => o.weight?.(y) ?? 0, last = S.length - 1;
    for (let r = 0; r < last; r++) for (let i = 0; i < seg; i++) {
      const p = paint((S[r].y + S[r + 1].y) / 2, angle(i + 0.5)), c = col(p.c ?? '#ffffff'), t = code(p), q = [id(r, i), id(r, i + 1), id(r + 1, i + 1), id(r + 1, i)], uvs = [[i / seg, r / last], [(i + 1) / seg, r / last], [(i + 1) / seg, (r + 1) / last], [i / seg, (r + 1) / last]], ys = [S[r].y, S[r].y, S[r + 1].y, S[r + 1].y];
      for (const j of sgn < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) put(V[q[j]], N[q[j]], c, t, W(ys[j]), uvs[j][0], uvs[j][1]);
    }
    if (full) for (const [r, d] of [[0, Math.sign(S[0].y - S[last].y) || 1], [last, Math.sign(S[last].y - S[0].y) || 1]] as const) {
      const s = S[r], mid = new THREE.Vector3(s.x, s.y + d * Math.min(s.rx, s.rf) * 0.35, s.z), n = new THREE.Vector3(0, d, 0), p = paint(s.y, 0), c = col(p.c ?? '#ffffff'), t = code(p); if (o.m) { mid.applyMatrix4(o.m); n.transformDirection(o.m); }
      for (let i = 0; i < seg; i++) { const A = V[id(r, i)], B = V[id(r, i + 1)], up = f.crossVectors(e1.subVectors(A, mid), e2.subVectors(B, mid)).dot(n) > 0; const [x, y, nx, ny] = up ? [A, B, N[id(r, i)], N[id(r, i + 1)]] : [B, A, N[id(r, i + 1)], N[id(r, i)]]; put(mid, n, c, t, W(s.y), 0, 0); put(x, nx, c, t, W(s.y), 0, 0); put(y, ny, c, t, W(s.y), 0, 0); }
    }
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), A = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    A('position', this.pos, 3); A('normal', this.nor, 3); A('aCol', this.colr, 3); A('aTint', this.tint, 1); A('aW', this.wt, 1); A('uv', this.uv, 2); return g;
  }
}
