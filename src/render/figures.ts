import * as THREE from 'three';
import { at, Builder, chunk, printMaterial } from './print';
import type { HatKind } from '../sim/types';

export const SKINS = ['#f2c9a0', '#d99e6e', '#a96a42', '#7a4a30', '#f7dcc0', '#5a3626'];
export const HAIRS = ['#2a1c1a', '#6b3a22', '#c98a3a', '#8f8a86', '#b5452c', '#17151c'];

type P3 = [number, number, number];
/** A pose is hand and foot targets in body space (facing +z, left is +x), plus the trunk's attitude. */
export interface Pose {
  x: number; y: number; z: number; yaw: number;
  lean: number; roll: number; twist: number; hip: number; flip: number;
  hl: P3; hr: P3; fl: P3; fr: P3; head: number; look: number;
  bat: null | { h: P3; d: P3 };
}
export interface Fig extends Pose {
  h: number; w: number; jersey: THREE.Color; trim: THREE.Color; pants: THREE.Color; skin: THREE.Color; hair: THREE.Color;
  beard: boolean; hat: HatKind; glove: 0 | 1 | -1; squash: number;
}

export const blank = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, lean: 0, roll: 0, twist: 0, hip: 0.8, flip: 0, hl: [0.42, 0.82, 0.12], hr: [-0.42, 0.82, 0.12], fl: [0.17, 0, 0], fr: [-0.17, 0, 0], head: 0, look: 0, bat: null });

const MAX = 18, ARM = 0.33, LEG = 0.44, SH = 1.36;

function hats(): Record<HatKind, THREE.BufferGeometry> {
  const b = () => new Builder(), W = '#ffffff';
  // tint 1 = team main color, 2 = team trim
  return {
    sailor: b().add(chunk(0.62, 0.16, 0.62, 0.6), at(0, 0.24, 0), W, 2).add(chunk(0.5, 0.16, 0.5, 0.8), at(0, 0.36, -0.03), W, 2).add(chunk(0.56, 0.07, 0.56, 0.7), at(0, 0.19, 0), W, 1).build(),
    goggles: b().add(chunk(0.62, 0.34, 0.62, 0.85), at(0, 0.2, -0.02), W, 1).add(new THREE.CylinderGeometry(0.115, 0.115, 0.1, 12), at(0.13, 0.25, 0.3, Math.PI / 2), W, 2).add(new THREE.CylinderGeometry(0.115, 0.115, 0.1, 12), at(-0.13, 0.25, 0.3, Math.PI / 2), W, 2)
      .add(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 10), at(0.13, 0.25, 0.31, Math.PI / 2), '#ffd98a').add(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 10), at(-0.13, 0.25, 0.31, Math.PI / 2), '#ffd98a').build(),
    horns: b().add(chunk(0.62, 0.32, 0.62, 0.85), at(0, 0.2, -0.02), W, 2).add(chunk(0.4, 0.05, 0.3, 0.7), at(0, 0.14, 0.36), W, 2)
      .add(new THREE.TorusGeometry(0.2, 0.065, 7, 10, Math.PI * 1.15), at(0.34, 0.26, -0.05, 0, -0.5, -1.2), '#f6ead0').add(new THREE.TorusGeometry(0.2, 0.065, 7, 10, Math.PI * 1.15), at(-0.34, 0.26, -0.05, 0, 0.5, Math.PI + 1.2 - Math.PI * 1.15 + 0.0), '#f6ead0').build(),
    nightcap: b().add(chunk(0.6, 0.12, 0.6, 0.7), at(0, 0.14, 0), W, 2).add(new THREE.ConeGeometry(0.27, 0.5, 10), at(0, 0.38, -0.05, -0.35), W, 1).add(new THREE.ConeGeometry(0.13, 0.42, 8), at(0.06, 0.56, -0.3, -1.9), W, 1).add(chunk(0.17, 0.17, 0.17, 1), at(0.08, 0.46, -0.52), W, 2).build(),
    snapper: b().add(chunk(0.66, 0.36, 0.68, 0.9), at(0, 0.2, -0.05), W, 1).add(chunk(0.4, 0.05, 0.32, 0.6), at(0, 0.13, 0.36), W, 2).add(new THREE.ConeGeometry(0.07, 0.16, 6), at(0, 0.42, 0.06), W, 2).add(new THREE.ConeGeometry(0.07, 0.16, 6), at(0, 0.4, -0.12, -0.4), W, 2).add(new THREE.ConeGeometry(0.07, 0.16, 6), at(0, 0.32, -0.3, -0.9), W, 2).build(),
    sprinkle: b().add(chunk(0.64, 0.24, 0.64, 0.9), at(0, 0.2, 0), W, 2).add(chunk(0.5, 0.22, 0.5, 1), at(0, 0.33, 0), W, 1).add(chunk(0.32, 0.18, 0.32, 1), at(0, 0.45, 0), W, 1).add(chunk(0.14, 0.14, 0.14, 1), at(0, 0.57, 0), '#d8332c').build(),
    brim: b().add(new THREE.CylinderGeometry(0.58, 0.55, 0.05, 16), at(0, 0.16, 0, -0.05), W, 1).add(chunk(0.5, 0.34, 0.5, 0.65), at(0, 0.32, -0.01), W, 1).add(chunk(0.53, 0.08, 0.53, 0.7), at(0, 0.21, 0), W, 2).build(),
    tophat: b().add(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 16), at(0, 0.18, 0), W, 1).add(new THREE.CylinderGeometry(0.32, 0.28, 0.46, 14), at(0, 0.42, 0), W, 1).add(new THREE.CylinderGeometry(0.297, 0.29, 0.09, 14), at(0, 0.26, 0), W, 2).build(),
  };
}

interface Part { mesh: THREE.InstancedMesh; line: THREE.InstancedMesh; n: number; a: Float32Array; b: Float32Array; c: Float32Array; geo: THREE.BufferGeometry }

/** Draws every player with a couple dozen draw calls, however many are on the field. */
export class Figures {
  group = new THREE.Group();
  private parts = {} as Record<string, Part>;
  private m0 = new THREE.Matrix4(); private m1 = new THREE.Matrix4(); private m2 = new THREE.Matrix4(); private body = new THREE.Matrix4(); private trunk = new THREE.Matrix4();
  private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1);
  private S = new THREE.Vector3(); private T = new THREE.Vector3(); private D = new THREE.Vector3(); private E = new THREE.Vector3(); private N = new THREE.Vector3();
  private white = new THREE.Color('#ffffff');

  constructor() {
    const mat = printMaterial({ fig: true }), line = printMaterial({ fig: true, outline: true }), W = '#ffffff';
    const make = (name: string, g: THREE.BufferGeometry, max: number) => {
      const mesh = new THREE.InstancedMesh(g, mat, max), ln = new THREE.InstancedMesh(g, line, max);
      ln.instanceMatrix = mesh.instanceMatrix; mesh.frustumCulled = ln.frustumCulled = false; mesh.count = ln.count = 0;
      const a = new Float32Array(max * 3), b = new Float32Array(max * 3), c = new Float32Array(max * 3);
      for (const [k, arr] of [['iA', a], ['iB', b], ['iC', c]] as const) { const at2 = new THREE.InstancedBufferAttribute(arr, 3); at2.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, at2); }
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(ln, mesh); this.parts[name] = { mesh, line: ln, n: 0, a, b, c, geo: g };
    };
    // torso: A jersey, B trim, C trousers. Origin at the hips.
    make('torso', new Builder().add(chunk(0.56, 0.62, 0.4, 0.62, 14), at(0, 0.36, 0), W, 1).add(chunk(0.6, 0.2, 0.42, 0.7), at(0, 0.54, 0), W, 1).add(chunk(0.5, 0.26, 0.38, 0.7), at(0, 0.02, 0), W, 3)
      .add(chunk(0.55, 0.08, 0.42, 0.6), at(0, 0.13, 0), W, 2).add(chunk(0.1, 0.4, 0.04, 0.6), at(0, 0.37, 0.2), W, 2).add(chunk(0.24, 0.1, 0.24, 0.8), at(0, 0.67, 0), W, 2)
      .add(chunk(0.3, 0.28, 0.04, 0.5), at(0, 0.4, -0.2), W, 2).build(), MAX);
    // head: A skin, B hair
    const eye = (s: number) => [at(0.115 * s, 0.05, 0.275), at(0.105 * s, 0.045, 0.315)] as const;
    const hd = new Builder().add(chunk(0.56, 0.52, 0.54, 0.72, 14), at(0, 0.03, 0), W, 1).add(chunk(0.46, 0.24, 0.44, 0.65), at(0, -0.17, 0.05), W, 1).add(chunk(0.13, 0.15, 0.17, 0.85, 8), at(0, -0.03, 0.31), '#f2d8d0', 1)
      .add(chunk(0.1, 0.15, 0.08, 0.9, 8), at(0.29, 0, 0), W, 1).add(chunk(0.1, 0.15, 0.08, 0.9, 8), at(-0.29, 0, 0), W, 1).add(chunk(0.54, 0.3, 0.3, 0.8), at(0, 0.03, -0.16), W, 2);
    for (const s of [1, -1]) { const [o, i] = eye(s); hd.add(chunk(0.16, 0.17, 0.06, 0.9, 8), o, '#fffaf0').add(chunk(0.06, 0.09, 0.05, 0.9, 8), i, '#1a1420').add(chunk(0.19, 0.055, 0.08, 0.7, 8), at(0.12 * s, 0.155, 0.3, 0, 0, -0.28 * s), W, 2); }
    hd.add(chunk(0.2, 0.04, 0.05, 0.7, 8), at(0.02, -0.17, 0.28), '#5a2020').add(chunk(0.06, 0.05, 0.05, 0.7, 6), at(0.05, -0.155, 0.285), '#fffaf0');
    make('head', hd.build(), MAX);
    make('beard', new Builder().add(chunk(0.5, 0.24, 0.4, 0.75), at(0, -0.24, 0.1), W, 1).add(chunk(0.34, 0.07, 0.1, 0.7, 8), at(0, -0.1, 0.3), W, 1).build(), MAX);
    make('upper', new Builder().add(chunk(0.2, ARM + 0.14, 0.2, 0.8, 10), at(0, -ARM / 2, 0), W, 1).build(), MAX * 2);
    make('fore', new Builder().add(chunk(0.2, ARM + 0.1, 0.2, 0.85, 10), at(0, -ARM / 2 + 0.02, 0), W, 1).add(chunk(0.22, 0.2, 0.2, 0.8, 10), at(0, -ARM - 0.02, 0), W, 1).build(), MAX * 2);
    make('glove', new Builder().add(chunk(0.36, 0.38, 0.17, 0.75, 10), at(0, -ARM - 0.12, 0.02), '#9a5a2c').add(chunk(0.13, 0.22, 0.13, 0.85, 8), at(0.18, -ARM - 0.02, 0.05), '#7c4420').build(), MAX);
    make('thigh', new Builder().add(chunk(0.25, LEG + 0.12, 0.26, 0.78, 10), at(0, -LEG / 2, 0), W, 3).build(), MAX * 2);
    make('shin', new Builder().add(chunk(0.2, LEG + 0.02, 0.21, 0.75, 10), at(0, -LEG / 2 + 0.03, 0), W, 2).add(chunk(0.23, 0.17, 0.42, 0.6, 10), at(0, -LEG + 0.05, 0.09), '#2a2024').build(), MAX * 2);
    make('bat', new Builder().add(new THREE.CylinderGeometry(0.075, 0.03, 0.95, 10), at(0, 0.45, 0), '#e8b36a').add(chunk(0.15, 0.12, 0.15, 0.9, 8), at(0, 0.92, 0), '#e8b36a').add(new THREE.CylinderGeometry(0.036, 0.036, 0.26, 8), at(0, 0.04, 0), '#3a2a2a').add(chunk(0.1, 0.05, 0.1, 0.8, 8), at(0, -0.1, 0), '#e8b36a').build(), 4);
    const h = hats(); for (const k of Object.keys(h) as HatKind[]) make('hat:' + k, h[k], MAX);
  }

  begin() { for (const k in this.parts) this.parts[k].n = 0; }
  private put(name: string, m: THREE.Matrix4, a: THREE.Color, b = this.white, c = this.white) {
    const p = this.parts[name]; if (p.n >= p.mesh.instanceMatrix.count) return;
    p.mesh.setMatrixAt(p.n, m); a.toArray(p.a, p.n * 3); b.toArray(p.b, p.n * 3); c.toArray(p.c, p.n * 3); p.n++;
  }
  /** Two-bone reach from S to T. Fills m1 (upper bone) and m2 (lower bone). */
  private limb(parent: THREE.Matrix4, len: number, px: number, py: number, pz: number, thick: number) {
    const { S, T, D, E, N } = this; D.subVectors(T, S); let d = D.length() || 0.001; D.divideScalar(d); const mx = len * 1.98; if (d > mx) { d = mx; T.copy(S).addScaledVector(D, d); }
    N.set(px, py, pz).addScaledVector(D, -(px * D.x + py * D.y + pz * D.z)).normalize();
    const h = Math.sqrt(Math.max(0, len * len - d * d / 4)); E.copy(S).addScaledVector(D, d / 2).addScaledVector(N, h);
    this.bone(S, E, N, thick, this.m1).premultiply(parent); this.bone(E, T, N, thick, this.m2).premultiply(parent);
  }
  private X = new THREE.Vector3(); private Y = new THREE.Vector3(); private Z = new THREE.Vector3();
  private bone(a: THREE.Vector3, b: THREE.Vector3, face: THREE.Vector3, th: number, out: THREE.Matrix4) {
    const { X, Y, Z } = this; Y.subVectors(a, b).normalize(); X.crossVectors(Y, face); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y);
    return out.makeBasis(X.multiplyScalar(th), Y, Z.multiplyScalar(th)).setPosition(a);
  }

  draw(f: Fig) {
    const { m0, body, trunk, q, e, v, one } = this, s = f.h * 1.16;
    // body: position, facing, whole-body flip around the hips
    m0.compose(v.set(f.x, f.y, f.z), q.setFromEuler(e.set(0, f.yaw, 0)), one.set(s, s * f.squash, s)); body.copy(m0);
    if (f.flip) { m0.makeTranslation(0, f.hip, 0); body.multiply(m0); m0.makeRotationX(f.flip); body.multiply(m0); m0.makeTranslation(0, -f.hip, 0); body.multiply(m0); }
    trunk.compose(v.set(0, f.hip, 0), q.setFromEuler(e.set(f.lean, f.twist, f.roll, 'YXZ')), one.set(1, 1, 1)).premultiply(body); e.order = 'XYZ';
    m0.copy(trunk).scale(v.set(f.w, 1, f.w)); this.put('torso', m0, f.jersey, f.trim, f.pants);
    m0.makeTranslation(0, 0.92, 0.03).premultiply(trunk); this.m1.makeRotationFromEuler(e.set(f.head, f.look, 0)); m0.multiply(this.m1);
    this.put('head', m0, f.skin, f.hair); if (f.beard) this.put('beard', m0, f.hair); this.put('hat:' + f.hat, m0, f.jersey, f.trim);
    // hands are given in body space at rest height, so convert through the trunk's lean
    const inv = this.inv.copy(trunk).invert().multiply(body), sh = SH - 0.8;
    const thick = 0.8 + f.w * 0.28;
    for (const side of [1, -1]) {
      const h = side > 0 ? f.hl : f.hr; this.S.set(0.33 * side * f.w, sh, 0); this.T.set(h[0], h[1], h[2]).applyMatrix4(inv);
      this.limb(trunk, ARM, 0.55 * side, -0.55, -0.6, thick); this.put('upper', this.m1, f.jersey); this.put('fore', this.m2, f.skin);
      if (f.glove === side) this.put('glove', this.m2, f.skin);
      const t = side > 0 ? f.fl : f.fr; this.S.set(0.14 * side * f.w, f.hip - 0.02, 0); this.T.set(t[0], t[1] + 0.08, t[2]);
      this.limb(body, LEG, 0.12 * side, 0.1, 1, thick); this.put('thigh', this.m1, f.jersey, f.trim, f.pants); this.put('shin', this.m2, f.jersey, f.trim, f.pants);
    }
    if (f.bat) {
      this.q.setFromUnitVectors(this.up, v.set(...f.bat.d).normalize()); m0.compose(v.set(...f.bat.h), this.q, one.set(1.1, 1.1, 1.1)).premultiply(body); this.put('bat', m0, this.white);
    }
  }
  private inv = new THREE.Matrix4(); private up = new THREE.Vector3(0, 1, 0);
  end() {
    for (const k in this.parts) {
      const p = this.parts[k]; p.mesh.count = p.line.count = p.n; p.mesh.visible = p.line.visible = p.n > 0; if (!p.n) continue;
      p.mesh.instanceMatrix.needsUpdate = true; for (const n of ['iA', 'iB', 'iC']) p.geo.getAttribute(n).needsUpdate = true;
    }
  }
}

// ---------------------------------------------------------------- pose library
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: P3, b: P3, t: number): P3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const ease = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
/** Piecewise blend through keyed values. */
function keys<T>(t: number, k: [number, T][], f: (a: T, b: T, t: number) => T): T {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) return f(k[i - 1][1], k[i][1], ease((t - k[i - 1][0]) / (k[i][0] - k[i - 1][0])));
  return k[k.length - 1][1];
}
export const Poses = {
  idle(p: Pose, t: number) { const b = Math.sin(t * 3) * 0.02; p.hip = 0.78 + b; p.hl = [0.42, 0.86 + b, 0.16]; p.hr = [-0.42, 0.86 + b, 0.16]; },
  ready(p: Pose, t: number) { const b = Math.sin(t * 5) * 0.025; p.hip = 0.62 + b; p.lean = 0.42; p.fl = [0.32, 0, 0.05]; p.fr = [-0.32, 0, -0.03]; p.hl = [0.34, 0.62 + b, 0.5]; p.hr = [-0.34, 0.62 + b, 0.5]; p.head = -0.3; },
  run(p: Pose, ph: number, sp: number) {
    const s = Math.sin(ph), c = Math.cos(ph), k = Math.min(1, sp / 9), st = 0.62 * k;
    p.hip = 0.76 + Math.abs(c) * 0.09 * k; p.lean = 0.12 + 0.24 * k; p.twist = s * 0.2 * k; p.head = -0.16 * k;
    p.fl = [0.13, Math.max(0, c) * 0.42 * k, s * st]; p.fr = [-0.13, Math.max(0, -c) * 0.42 * k, -s * st];
    p.hl = [0.38, 1.02 + Math.max(0, -s) * 0.3 * k, -s * 0.5 * k + 0.14]; p.hr = [-0.38, 1.02 + Math.max(0, s) * 0.3 * k, s * 0.5 * k + 0.14];
  },
  reachUp(p: Pose) { p.hip = 0.8; p.hl = [0.2, 1.95, 0.25]; p.hr = [-0.16, 1.85, 0.22]; p.head = -0.45; },
  scoop(p: Pose) { p.hip = 0.48; p.lean = 0.75; p.fl = [0.36, 0, 0.1]; p.fr = [-0.36, 0, -0.1]; p.hl = [0.12, 0.3, 0.6]; p.hr = [-0.1, 0.34, 0.55]; p.head = -0.3; },
  crouch(p: Pose, t: number) { p.hip = 0.36; p.lean = 0.28; p.fl = [0.36, 0, 0.1]; p.fr = [-0.36, 0, 0.1]; p.hl = [0.1, 0.72 + Math.sin(t * 4) * 0.015, 0.62]; p.hr = [-0.3, 0.42, 0.3]; p.head = -0.1; },
  windup(p: Pose, u: number, hand: number) {
    // u: 0 set, ~0.55 knee up, 1 release, 1.5 follow through. Written right-handed, mirrored after.
    p.hip = keys<number>(u, [[0, 0.8], [0.5, 0.8], [1, 0.62], [1.5, 0.66]], mix); p.twist = keys<number>(u, [[0, -0.2], [0.55, -1.25], [0.9, -0.2], [1.05, 0.75], [1.5, 1.0]], mix);
    p.lean = keys<number>(u, [[0, 0.05], [0.55, -0.22], [1, 0.42], [1.4, 0.85]], mix);
    p.fl = keys<P3>(u, [[0, [0.15, 0, 0]], [0.5, [0.2, 0.72, 0.36]], [0.92, [0.12, 0, 0.92]], [1.5, [0.12, 0, 0.92]]], mix3);
    p.fr = keys<P3>(u, [[0, [-0.15, 0, 0]], [0.95, [-0.15, 0, -0.1]], [1.5, [-0.2, 0.3, 0.2]]], mix3);
    p.hr = keys<P3>(u, [[0, [-0.05, 1.05, 0.34]], [0.35, [-0.05, 1.5, 0.3]], [0.7, [-0.72, 1.25, -0.4]], [0.9, [-0.55, 1.85, -0.1]], [1.02, [-0.2, 1.75, 0.62]], [1.3, [0.3, 0.6, 0.72]], [1.5, [0.35, 0.5, 0.6]]], mix3);
    p.hl = keys<P3>(u, [[0, [0.05, 1.05, 0.34]], [0.35, [0.05, 1.5, 0.3]], [0.75, [0.4, 1.3, 0.62]], [1.05, [0.45, 1.0, 0.05]], [1.5, [0.45, 0.95, -0.1]]], mix3);
    if (hand < 0) mirror(p);
  },
  throw(p: Pose, u: number, hand: number) {
    p.hip = 0.7; p.twist = keys<number>(u, [[0, -0.8], [0.5, 0], [1, 0.8]], mix); p.lean = keys<number>(u, [[0, -0.1], [0.5, 0.2], [1, 0.45]], mix); p.fl = [0.15, 0, 0.45]; p.fr = [-0.2, 0, -0.35];
    p.hr = keys<P3>(u, [[0, [-0.6, 1.6, -0.35]], [0.5, [-0.25, 1.9, 0.4]], [1, [0.2, 0.8, 0.65]]], mix3); p.hl = [0.45, 1.15, 0.25]; if (hand < 0) mirror(p);
  },
  /** Batting, written for a right-hander: plate toward +z, pitcher toward +x. s < 0 is the stance, 0..1 the swing. */
  bat(p: Pose, s: number, t: number, hand: number, power: boolean, load: number) {
    const w = Math.sin(t * 6) * 0.03;
    p.fl = [0.34, 0, 0.04]; p.fr = [-0.34, 0, 0]; p.hip = 0.68; p.lean = 0.2; p.look = 1.1; p.head = -0.02;
    let h: P3, d: P3;
    if (s < 0) {
      p.twist = -0.3 - load * 0.3; h = [-0.2 - load * 0.12, 1.42 + w, 0.26 - load * 0.05]; d = [-0.35 + w * 2, 0.92, -0.25]; p.fl = [0.34 + load * 0.1, load * 0.16, 0.05];
    } else {
      const big = power ? 1 : 0.6;
      p.twist = keys<number>(s, [[0, -0.6], [0.35, 0.5], [1, 1.35]], mix); p.look = 1.1 - p.twist * 0.55; p.hip = 0.62; p.fl = [0.5, 0, 0.05]; p.lean = 0.2 - 0.25 * big * ease((s - 0.4) * 2);
      const a = keys<number>(s, [[0, -0.1], [0.35, 1.62], [0.6, 2.9], [1, 4.0]], mix), el = keys<number>(s, [[0, 0.7], [0.3, -0.12], [0.55, 0.05], [1, 0.75 * big]], mix);
      h = keys<P3>(s, [[0, [-0.24, 1.35, 0.26]], [0.35, [0.12, 0.98, 0.55]], [0.65, [0.42, 1.15, 0.34]], [1, [0.36, 1.5, 0.05]]], mix3); d = [-Math.cos(a), el, Math.sin(a)];
    }
    p.bat = { h, d }; const k = 0.07 / Math.hypot(...d); p.hr = [h[0] + d[0] * k, h[1] + d[1] * k, h[2] + d[2] * k]; p.hl = [h[0] - d[0] * k, h[1] - d[1] * k, h[2] - d[2] * k];
    if (hand < 0) mirror(p);
  },
  buntPose(p: Pose, hand: number) {
    p.hip = 0.58; p.lean = 0.3; p.twist = 0.9; p.look = 0.4; p.fl = [0.3, 0, 0.06]; p.fr = [-0.3, 0, 0]; p.bat = { h: [0.02, 0.98, 0.42], d: [0.25, 0.12, 1] }; p.hr = [0.1, 1.0, 0.72]; p.hl = [0.02, 0.98, 0.4]; if (hand < 0) mirror(p);
  },
  duck(p: Pose, u: number, hand: number) { p.hip = mix(0.68, 0.26, u); p.lean = mix(0.2, 0.9, u); p.fl = [0.4, 0, 0.1]; p.fr = [-0.4, 0, -0.1]; p.hl = [0.25, 0.9 - u * 0.1, 0.35]; p.hr = [-0.2, 0.95 - u * 0.1, 0.3]; p.head = 0.4; p.bat = { h: [-0.2, 0.85, 0.3], d: [-0.8, 0.2, -0.4] }; if (hand < 0) mirror(p); },
  dive(p: Pose, u: number) { p.flip = 1.35; p.hip = 0.8; p.y = 0.16 + Math.sin(Math.PI * Math.min(1, u)) * 0.45 - 0.45; p.hl = [0.12, 2.1, 0.12]; p.hr = [-0.25, 1.95, 0.1]; p.fl = [0.16, 0, -0.12]; p.fr = [-0.16, 0.1, -0.25]; p.head = -0.7; },
  prone(p: Pose, t: number) { p.flip = 1.5; p.hip = 0.8; p.y = -0.52; p.hl = [0.5, 1.7, 0.05]; p.hr = [-0.5, 1.75, 0.05]; p.fl = [0.25, 0, -0.05]; p.fr = [-0.25, 0, 0.05 + Math.sin(t * 9) * 0.12]; p.head = -0.4; },
  tumble(p: Pose, u: number) { if (u < 0.6) { const k = u / 0.6; p.flip = -k * Math.PI * 2 - 0.3; p.y = Math.sin(k * Math.PI) * 1.3; p.hl = [0.75, 1.5, 0.2]; p.hr = [-0.75, 1.4, 0.2]; p.fl = [0.35, 0.2, 0.35]; p.fr = [-0.35, 0.1, 0.1]; } else { p.flip = -1.5; p.y = -0.5; p.hl = [0.75, 1.3, 0.1]; p.hr = [-0.75, 1.4, 0.1]; p.fl = [0.35, 0, 0.1]; p.fr = [-0.35, 0, 0.1]; } },
  slide(p: Pose) { p.flip = -1.05; p.y = -0.38; p.hip = 0.8; p.fl = [0.12, 0, 0.1]; p.fr = [-0.18, 0.35, 0.3]; p.hl = [0.6, 1.6, -0.1]; p.hr = [-0.5, 1.7, 0]; p.head = 0.5; },
  charge(p: Pose, ph: number) { Poses.run(p, ph, 12); p.lean = 0.75; p.head = -0.2; p.hl = [0.2, 1.15, 0.42]; p.hr = [-0.2, 1.05, 0.42]; p.twist = 0.5; },
  cheer(p: Pose, t: number) { const j = Math.abs(Math.sin(t * 7)); p.y += j * 0.35; p.hip = 0.78; p.hl = [0.45, 1.95 + j * 0.1, 0.05]; p.hr = [-0.45, 1.95, 0.05]; p.fl = [0.25, 0, -j * 0.2]; p.fr = [-0.2, j * 0.15, 0.1]; p.head = -0.25; },
  sulk(p: Pose, t: number) { p.hip = 0.74; p.lean = 0.35; p.head = 0.55; p.hl = [0.3, 0.7, 0.3 + Math.sin(t * 2) * 0.02]; p.hr = [-0.3, 0.7, 0.3]; },
  point(p: Pose) { p.hip = 0.8; p.hl = [0.85, 1.9, 0.35]; p.hr = [-0.4, 0.95, 0.2]; p.head = -0.2; p.look = 0.5; },
};
function mirror(p: Pose) {
  const f = (a: P3): P3 => [-a[0], a[1], a[2]]; [p.hl, p.hr] = [f(p.hr), f(p.hl)]; [p.fl, p.fr] = [f(p.fr), f(p.fl)]; p.twist = -p.twist; p.look = -p.look; p.roll = -p.roll; if (p.bat) p.bat = { h: f(p.bat.h), d: f(p.bat.d) };
}
