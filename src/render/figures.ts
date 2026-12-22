import * as THREE from 'three';
import { printMaterial } from './print';
import * as B from './body';
import { TEAMS } from '../sim/teams';
import type { HatKind } from '../sim/types';

export const SKINS = ['#e8b48c', '#c98a5c', '#96603c', '#6e4229', '#f0c6a4', '#4f2f20'];
export const HAIRS = ['#241814', '#5a3420', '#b07a34', '#77716c', '#96401f', '#15131a'];

type P3 = [number, number, number];
/** A pose is wrist and sole targets in body space (facing +z, left is +x), plus the trunk's attitude. */
export interface Pose {
  x: number; y: number; z: number; yaw: number;
  lean: number; roll: number; twist: number; hip: number; flip: number;
  hl: P3; hr: P3; fl: P3; fr: P3; head: number; look: number;
  /** How much of the twist the hips take. A swing leads with the hips, a throw lags them. */
  hips: number;
  bat: null | { h: P3; d: P3 };
}
export interface Fig extends Pose {
  h: number; w: number; jersey: THREE.Color; trim: THREE.Color; pants: THREE.Color; skin: THREE.Color; hair: THREE.Color; hands: THREE.Color;
  beard: boolean; hat: HatKind; glove: 0 | 1 | -1; squash: number; num: number; crest: number; gear: boolean; flap: boolean;
}

export const blank = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, lean: 0, roll: 0, twist: 0, hip: 0.96, flip: 0, hl: [0.38, 0.93, 0.1], hr: [-0.38, 0.93, 0.1], fl: [0.17, 0, 0], fr: [-0.17, 0, 0], head: 0, look: 0, hips: 0.42, bat: null });

const MAX = 20, { arm: ARM, leg: LEG } = B.RIG;
interface Part { mesh: THREE.InstancedMesh; shade: THREE.InstancedMesh | null; n: number; attrs: Record<string, Float32Array>; geo: THREE.BufferGeometry; skin: boolean }

/** Draws every player in a few dozen draw calls, however many are on the field. Each limb is one skin bent across two bones. */
export class Figures {
  group = new THREE.Group();
  private parts = {} as Record<string, Part>;
  private m0 = new THREE.Matrix4(); private m1 = new THREE.Matrix4(); private m2 = new THREE.Matrix4(); private m3 = new THREE.Matrix4(); private body = new THREE.Matrix4(); private pelvis = new THREE.Matrix4(); private chest = new THREE.Matrix4();
  private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1);
  private S = new THREE.Vector3(); private T = new THREE.Vector3(); private D = new THREE.Vector3(); private E = new THREE.Vector3(); private N = new THREE.Vector3();
  private white = new THREE.Color('#ffffff'); private tag = new THREE.Color();

  constructor() {
    const rigid = printMaterial({ fig: true }), bend = printMaterial({ fig: true, skin: true }), sr = printMaterial({ fig: true, shadow: 0.42 }), sb = printMaterial({ fig: true, skin: true, shadow: 0.42 });
    const make = (name: string, g: THREE.BufferGeometry, max: number, skin = false, own?: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(g, own ?? (skin ? bend : rigid), max), shade = own ? null : new THREE.InstancedMesh(g, skin ? sb : sr, max), attrs: Record<string, Float32Array> = {};
      for (const [k, n] of [['iA', 3], ['iB', 3], ['iC', 3], ...(skin ? [['iM0', 4], ['iM1', 4], ['iM2', 4]] : [])] as [string, number][]) { const a = new THREE.InstancedBufferAttribute((attrs[k] = new Float32Array(max * n)), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.count = 0; this.group.add(mesh);
      if (shade) { shade.instanceMatrix = mesh.instanceMatrix; shade.frustumCulled = false; shade.count = 0; shade.renderOrder = 1; this.group.add(shade); }
      this.parts[name] = { mesh, shade, n: 0, attrs, geo: g, skin };
    };
    make('torso', B.torso(), MAX, true); make('arm', B.arm(), MAX * 2, true); make('leg', B.leg(), MAX * 2, true); make('vest', B.vest(), 2, true); make('guard', B.guard(), 4, true);
    make('foot', B.foot(), MAX * 2); make('hand', B.hand(), MAX * 2); make('mitt', B.mitt(), MAX); make('head', B.head(), MAX); make('beard', B.beard(), MAX); make('mask', B.mask(), 2); make('bat', B.bat(), 4); make('flap', B.flaps(), 8);
    make('num', B.digits(), MAX, false, printMaterial({ fig: true, digits: true, map: B.digitAtlas(TEAMS.map((t) => t.name[0])) }));
    const h = B.hats(); for (const k of Object.keys(h) as HatKind[]) make('hat:' + k, h[k], MAX);
  }

  begin() { for (const k in this.parts) this.parts[k].n = 0; }
  private put(name: string, m: THREE.Matrix4, a: THREE.Color, b = this.white, c = this.white, second?: THREE.Matrix4) {
    const p = this.parts[name], i = p.n; if (i >= p.mesh.instanceMatrix.count) return;
    p.mesh.setMatrixAt(i, m); a.toArray(p.attrs.iA, i * 3); b.toArray(p.attrs.iB, i * 3); c.toArray(p.attrs.iC, i * 3);
    if (p.skin) { const s = (second ?? m).elements; for (let r = 0; r < 3; r++) { const o = p.attrs['iM' + r]; for (let k = 0; k < 4; k++) o[i * 4 + k] = s[k * 4 + r]; } }
    p.n++;
  }
  /** Two-bone reach from S to T in body space. Fills m1 (upper bone) and m2 (lower bone, still measured from the top joint). */
  private limb(len: number, thick: number) {
    const { S, T, D, E, N } = this; D.subVectors(T, S); let d = D.length() || 0.001; D.divideScalar(d); const mx = len * 1.992; if (d > mx) { d = mx; T.copy(S).addScaledVector(D, d); }
    N.addScaledVector(D, -N.dot(D)); if (N.lengthSq() < 1e-6) N.set(0, 0, 1).addScaledVector(D, -D.z); N.normalize();
    const h = Math.sqrt(Math.max(0, len * len - (d * d) / 4)); E.copy(S).addScaledVector(D, d / 2).addScaledVector(N, h);
    this.bone(S, E, N, thick, this.m1).premultiply(this.body); this.bone(E, T, N, thick, this.m2).premultiply(this.body); this.m3.copy(this.m2); this.m2.multiply(this.m0.makeTranslation(0, len, 0));
  }
  private X = new THREE.Vector3(); private Y = new THREE.Vector3(); private Z = new THREE.Vector3();
  private bone(a: THREE.Vector3, b: THREE.Vector3, face: THREE.Vector3, th: number, out: THREE.Matrix4) {
    const { X, Y, Z } = this; Y.subVectors(a, b).normalize(); X.crossVectors(Y, face); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y);
    return out.makeBasis(X.multiplyScalar(th), Y, Z.multiplyScalar(th)).setPosition(a);
  }
  private rot(x: number, y: number, z: number) { this.e.set(x, y, z, 'YXZ'); return this.q.setFromEuler(this.e); }

  draw(f: Fig) {
    const { m0, m1, m2, m3, body, pelvis, chest, S, T, N, v, one } = this, s = f.h * 1.18;
    // body: position, facing, whole-body flip around the hips
    body.compose(v.set(f.x, f.y, f.z), this.rot(0, f.yaw, 0), one.set(s, s * f.squash, s));
    if (f.flip) { body.multiply(m0.makeTranslation(0, f.hip, 0)).multiply(m0.makeRotationX(f.flip)).multiply(m0.makeTranslation(0, -f.hip, 0)); }
    pelvis.compose(v.set(0, f.hip, 0), this.rot(f.lean * 0.4, f.twist * f.hips, f.roll * 0.5), one.set(1, 1, 1));
    chest.compose(v.set(0, 0.09, 0), this.rot(f.lean * 0.6, f.twist * (1 - f.hips), f.roll * 0.5), one).multiply(m0.makeTranslation(0, -0.09, 0)).premultiply(pelvis);
    const bulk = 1.0 + (f.w - 1) * 0.85, thick = 1.04 + (f.w - 1) * 1.0, wide = v.set(bulk, 1, bulk);
    m1.copy(pelvis).scale(wide).premultiply(body); m2.copy(chest).scale(wide).premultiply(body); this.put('torso', m1, f.jersey, f.trim, f.pants, m2); if (f.gear) this.put('vest', m1, f.trim, f.jersey, this.white, m2);
    this.put('num', m2, f.jersey, f.trim, this.tag.setRGB(Math.floor(f.num / 10), f.num % 10, 10 + f.crest));
    // head keeps its own turn on top of the chest
    m1.copy(chest).multiply(m0.makeTranslation(0, B.RIG.neck, 0)).multiply(m0.makeRotationFromEuler(this.e.set(f.head, f.look, 0, 'YXZ'))).multiply(m0.makeScale(1.08, 1.06, 1.08)).premultiply(body);
    this.put('head', m1, f.skin, f.hair); if (f.beard) this.put('beard', m1, f.hair); if (f.gear) this.put('mask', m1, f.jersey, f.trim); else this.put('hat:' + f.hat, m1, f.jersey, f.trim); if (f.flap) this.put('flap', m1, f.jersey, f.trim);
    for (const side of [1, -1]) {
      const h = side > 0 ? f.hl : f.hr; S.set(B.RIG.shoulderX * side * bulk, B.RIG.shoulderY, 0).applyMatrix4(chest); T.set(h[0], h[1], h[2]); N.set(0.62 * side, -0.62, -0.55).transformDirection(chest);
      this.limb(ARM, thick); this.put('arm', m1, f.jersey, f.trim, f.skin, m2); m3.multiply(m0.makeTranslation(0, -ARM, 0)); this.put(f.glove === side ? 'mitt' : 'hand', m3, f.hands, f.trim); if (f.glove === side) this.pocket.set(0, -0.17, -0.1).applyMatrix4(m3);
      const t = side > 0 ? f.fl : f.fr; S.set(B.RIG.hipX * side * bulk, -0.035, 0).applyMatrix4(pelvis); T.set(t[0], t[1] + B.RIG.ankle, t[2]); N.set((t[0] - S.x) * 1.5 + 0.12 * side, 0.15, 1); m0.makeRotationY(f.twist * f.hips * 0.6); N.transformDirection(m0);
      this.limb(LEG, thick * 0.99); this.put('leg', m1, f.jersey, f.trim, f.pants, m2); if (f.gear) this.put('guard', m1, f.trim, f.jersey, this.white, m2);
      // soles stay flat on the ground and roll off the toe as the heel lifts
      const lift = Math.min(1, Math.max(0, t[1]) / 0.12), dz = T.z - this.E.z, dy = T.y - this.E.y, toe = (Math.atan2(-dz, Math.max(0.05, -dy)) * 0.85 + 0.12) * lift;
      m0.compose(T, this.rot(toe, 0.2 * side + f.twist * f.hips * 0.55, 0), one.set(1.06, 1.06, 1.06)).premultiply(body); this.put('foot', m0, f.jersey, f.trim);
    }
    if (f.bat) { this.q.setFromUnitVectors(this.up, v.set(...f.bat.d).normalize()); m0.compose(v.set(...f.bat.h), this.q, one.set(1.14, 1.08, 1.14)).premultiply(body); this.put('bat', m0, f.jersey, f.trim); }
  }
  private up = new THREE.Vector3(0, 1, 0);
  /** World position of the pocket of the last mitt drawn, so a held ball can sit in it. */
  readonly pocket = new THREE.Vector3();
  end() {
    for (const k in this.parts) {
      const p = this.parts[k]; p.mesh.count = p.n; p.mesh.visible = p.n > 0; if (p.shade) { p.shade.count = p.n; p.shade.visible = p.n > 0; } if (!p.n) continue;
      p.mesh.instanceMatrix.needsUpdate = true; for (const n in p.attrs) p.geo.getAttribute(n).needsUpdate = true;
    }
  }
}

// ---------------------------------------------------------------- pose library
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: P3, b: P3, t: number): P3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const ease = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
/** Blend through keyed values. */
function keys<T>(t: number, k: [number, T][], f: (a: T, b: T, t: number) => T): T {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) return f(k[i - 1][1], k[i][1], ease((t - k[i - 1][0]) / (k[i][0] - k[i - 1][0])));
  return k[k.length - 1][1];
}
const num = (t: number, k: [number, number][]) => keys(t, k, mix), vec = (t: number, k: [number, P3][]) => keys(t, k, mix3);

export const Poses = {
  idle(p: Pose, t: number) { const b = Math.sin(t * 1.9) * 0.012, s = Math.sin(t * 0.8); p.hip = 0.95 + b * 0.5; p.roll = s * 0.03; p.lean = 0.05; p.fl = [0.21, 0, 0.03]; p.fr = [-0.21, 0, -0.03]; p.hl = [0.4, 0.93 + b, 0.12]; p.hr = [-0.4, 0.93 + b, 0.12]; p.look = s * 0.18; },
  ready(p: Pose, t: number) { const b = Math.sin(t * 3.2) * 0.016; p.hip = 0.75 + b; p.lean = 0.72; p.roll = Math.sin(t * 1.6) * 0.03; p.fl = [0.37, 0, 0.04]; p.fr = [-0.37, 0, -0.04]; p.hl = [0.22, 0.72 + b, 0.52]; p.hr = [-0.22, 0.72 + b, 0.52]; p.head = -0.55; },
  run(p: Pose, ph: number, sp: number) {
    const s = Math.sin(ph), c = Math.cos(ph), k = Math.min(1, sp / 8), st = 0.56 * k, up = (a: number) => Math.max(0, Math.cos(a + 0.55));
    p.hip = 0.9 + Math.abs(c) * 0.06 * k; p.lean = 0.12 + 0.24 * k; p.twist = s * 0.52 * k; p.hips = -0.3; p.roll = c * 0.05 * k; p.head = -0.2 * k; p.look = -s * 0.2 * k;
    p.fl = [0.1, up(ph) * 0.5 * k, s * st + up(ph) * 0.06]; p.fr = [-0.1, up(ph + Math.PI) * 0.5 * k, -s * st + up(ph + Math.PI) * 0.06];
    p.hl = [0.3 - Math.max(0, -s) * 0.12, 1.12 + Math.max(0, -s) * 0.26 * k, -s * 0.42 * k + 0.12]; p.hr = [-0.3 + Math.max(0, s) * 0.12, 1.12 + Math.max(0, s) * 0.26 * k, s * 0.42 * k + 0.12];
  },
  reachUp(p: Pose) { p.hip = 0.95; p.lean = -0.08; p.fl = [0.24, 0, 0.06]; p.fr = [-0.24, 0, -0.1]; p.hl = [0.14, 2.06, 0.2]; p.hr = [-0.14, 1.94, 0.24]; p.head = -0.5; },
  scoop(p: Pose) { p.hip = 0.56; p.lean = 1.1; p.fl = [0.4, 0, 0.12]; p.fr = [-0.4, 0, -0.12]; p.hl = [0.1, 0.24, 0.58]; p.hr = [-0.08, 0.3, 0.54]; p.head = -0.5; },
  crouch(p: Pose, t: number) { p.hip = 0.44 + Math.sin(t * 2.2) * 0.006; p.lean = 0.42; p.fl = [0.34, 0.03, 0.06]; p.fr = [-0.34, 0.03, 0.06]; p.hl = [0.1, 0.88 + Math.sin(t * 3) * 0.01, 0.6]; p.hr = [-0.24, 0.5, 0.26]; p.head = -0.34; },
  windup(p: Pose, u: number, hand: number) {
    // u: 0 set, ~0.55 knee up, 1 release, 1.5 follow through. Written right-handed, mirrored after.
    p.hip = num(u, [[0, 0.95], [0.25, 0.93], [0.55, 0.95], [0.85, 0.74], [1.05, 0.7], [1.5, 0.76]]); p.hips = num(u, [[0, 0.5], [0.6, 0.55], [0.86, 0.1], [1.05, 0.5], [1.5, 0.5]]);
    p.twist = num(u, [[0, -0.35], [0.55, -1.45], [0.78, -1.25], [0.94, 0.05], [1.06, 0.95], [1.5, 1.35]]); p.look = -p.twist * num(u, [[0, 0.95], [1, 0.8], [1.5, 0.35]]);
    p.lean = num(u, [[0, 0.06], [0.5, -0.12], [0.8, -0.3], [1, 0.5], [1.25, 1.02], [1.5, 0.95]]); p.roll = num(u, [[0, 0], [0.8, 0.12], [1, -0.32], [1.5, -0.1]]); p.head = num(u, [[0, 0], [0.8, 0.1], [1.25, -0.6], [1.5, -0.6]]);
    p.fl = vec(u, [[0, [0.16, 0, 0.04]], [0.2, [0.17, 0, -0.1]], [0.52, [0.1, 0.62, 0.26]], [0.74, [0.14, 0.34, 0.74]], [0.88, [0.12, 0, 0.92]], [1.5, [0.12, 0, 0.92]]]); p.fr = vec(u, [[0, [-0.16, 0, 0]], [0.96, [-0.14, 0, -0.12]], [1.2, [-0.24, 0.34, 0]], [1.5, [-0.34, 0.08, 0.62]]]);
    p.hr = vec(u, [[0, [-0.04, 1.22, 0.32]], [0.28, [-0.02, 1.62, 0.28]], [0.52, [-0.06, 1.3, 0.3]], [0.72, [-0.5, 1.02, -0.42]], [0.86, [-0.62, 1.66, -0.34]], [0.95, [-0.56, 1.92, 0.1]], [1.02, [-0.24, 1.72, 0.66]], [1.18, [0.3, 0.78, 0.72]], [1.5, [0.42, 0.62, 0.42]]]);
    p.hl = vec(u, [[0, [0.05, 1.22, 0.32]], [0.28, [0.07, 1.62, 0.28]], [0.52, [0.04, 1.3, 0.32]], [0.78, [0.4, 1.42, 0.62]], [0.95, [0.44, 1.2, 0.36]], [1.1, [0.4, 1.02, 0.06]], [1.5, [0.44, 0.98, -0.08]]]);
    if (hand < 0) mirror(p);
  },
  throw(p: Pose, u: number, hand: number) {
    p.hip = num(u, [[0, 0.86], [0.5, 0.78], [1, 0.8]]); p.twist = num(u, [[0, -1.2], [0.3, -0.9], [0.55, 0.3], [1, 1.1]]); p.hips = 0.35; p.look = -p.twist * 0.7; p.lean = num(u, [[0, -0.18], [0.5, 0.24], [1, 0.6]]); p.fl = [0.16, 0, 0.52]; p.fr = vec(u, [[0, [-0.2, 0, -0.4]], [0.6, [-0.2, 0.05, -0.4]], [1, [-0.24, 0.2, -0.25]]]);
    p.hr = vec(u, [[0, [-0.6, 1.46, -0.34]], [0.35, [-0.58, 1.86, -0.1]], [0.52, [-0.26, 1.86, 0.52]], [1, [0.24, 0.86, 0.6]]]); p.hl = vec(u, [[0, [0.4, 1.44, 0.5]], [0.5, [0.42, 1.2, 0.2]], [1, [0.42, 1.06, -0.05]]]); if (hand < 0) mirror(p);
  },
  /** Batting, written for a right-hander: plate toward +z, pitcher toward +x. s < 0 is the stance, 0..1 the swing. */
  bat(p: Pose, s: number, t: number, hand: number, power: boolean, load: number) {
    const w = Math.sin(t * 4.2) * 0.02, sway = Math.sin(t * 2.1) * 0.014; let h: P3, d: P3;
    if (s < 0) {
      p.hip = 0.83 - load * 0.03; p.lean = 0.3; p.twist = -0.42 - load * 0.38; p.hips = 0.3; p.roll = 0.05 + load * 0.05 + sway; p.fl = [0.36 + load * 0.08, load * 0.13, 0.05]; p.fr = [-0.34, 0, -0.02];
      h = [-0.27 - load * 0.08, 1.44 + w, 0.24 - load * 0.06]; d = [-0.34 + w * 3, 0.9, -0.34 + w]; p.look = 1.28 - p.twist * 0.72; p.head = -0.05;
    } else {
      const big = power ? 1 : 0.7, a = num(s, [[0, -0.3], [0.16, 0.25], [0.35, 1.62], [0.55, 3.05], [1, 4.35]]), el = num(s, [[0, 0.95], [0.18, 0.32], [0.35, -0.16], [0.55, 0.02], [1, 0.72 * big]]);
      p.twist = num(s, [[0, -0.78], [0.16, -0.3], [0.35, 0.72], [0.6, 1.4], [1, 1.75 * (0.8 + 0.2 * big)]]); p.hips = num(s, [[0, 0.1], [0.16, -0.6], [0.35, 0.75], [1, 0.62]]); p.look = 1.28 - p.twist * 0.62; p.hip = num(s, [[0, 0.8], [0.35, 0.78], [1, 0.84]]); p.lean = num(s, [[0, 0.3], [0.35, 0.2], [1, -0.16 * big]]); p.roll = num(s, [[0, 0.08], [0.35, 0.16], [1, 0.1]]); p.head = num(s, [[0, 0], [0.35, 0.2], [1, -0.1]]);
      p.fl = [0.5, 0, 0.06]; p.fr = vec(s, [[0, [-0.34, 0, -0.02]], [0.35, [-0.3, 0.08, 0]], [1, [-0.24, 0.14, 0.02]]]);
      h = vec(s, [[0, [-0.32, 1.42, 0.2]], [0.16, [-0.16, 1.24, 0.38]], [0.35, [0.16, 1.05, 0.56]], [0.55, [0.44, 1.22, 0.4]], [1, [0.34, 1.6, -0.06]]]); d = [-Math.cos(a), el, Math.sin(a)];
    }
    p.bat = { h, d }; const k = 0.062 / Math.hypot(...d); p.hr = [h[0] + d[0] * k * 1.6, h[1] + d[1] * k * 1.6, h[2] + d[2] * k * 1.6]; p.hl = [h[0] - d[0] * k * 0.4, h[1] - d[1] * k * 0.4, h[2] - d[2] * k * 0.4];
    // hands hang below the wrists, so lift the wrists a touch off the handle
    for (const q of [p.hl, p.hr]) { q[1] += 0.03; q[2] -= 0.05; } if (hand < 0) mirror(p);
  },
  buntPose(p: Pose, hand: number) { p.hip = 0.68; p.lean = 0.42; p.twist = 1.15; p.hips = 0.6; p.look = 0.1; p.fl = [0.36, 0, 0.1]; p.fr = [-0.34, 0, 0]; p.bat = { h: [0.06, 1.0, 0.36], d: [0.16, 0.12, 1] }; p.hr = [0.12, 1.06, 0.8]; p.hl = [0.05, 1.03, 0.32]; if (hand < 0) mirror(p); },
  duck(p: Pose, u: number, hand: number) { p.hip = mix(0.83, 0.36, u); p.lean = mix(0.3, 1.15, u); p.fl = [0.42, 0, 0.12]; p.fr = [-0.42, 0, -0.12]; p.hl = [0.24, mix(1.3, 0.9, u), 0.42]; p.hr = [-0.2, mix(1.35, 0.95, u), 0.36]; p.head = 0.5; p.bat = { h: [-0.18, mix(1.3, 0.86, u), 0.36], d: [-0.9, 0.12, -0.35] }; if (hand < 0) mirror(p); },
  dive(p: Pose, u: number) { p.flip = 1.36; p.hip = 0.95; p.y = 0.2 + Math.sin(Math.PI * Math.min(1, u)) * 0.5 - 0.72; p.lean = -0.18; p.hl = [0.12, 2.16, 0.1]; p.hr = [-0.26, 2.0, 0.08]; p.fl = [0.16, 0.06, -0.16]; p.fr = [-0.2, 0.2, -0.34]; p.head = -0.8; },
  prone(p: Pose, t: number) { p.flip = 1.48; p.hip = 0.95; p.y = -0.76; p.lean = -0.12; p.hl = [0.4, 1.9, 0.1]; p.hr = [-0.44, 1.85, 0.1]; p.fl = [0.24, 0, -0.05]; p.fr = [-0.24, 0.12, -0.1 + Math.sin(t * 7) * 0.08]; p.head = -0.5; },
  tumble(p: Pose, u: number) {
    if (u < 0.58) { const k = u / 0.58; p.flip = -k * Math.PI * 2 - 0.3; p.y = Math.sin(k * Math.PI) * 1.5; p.roll = Math.sin(k * 9) * 0.4; p.twist = Math.sin(k * 7) * 0.8; p.hl = [0.7, 1.75, 0.2 + Math.sin(k * 11) * 0.3]; p.hr = [-0.72, 1.6, 0.25]; p.fl = [0.42, 0.24, 0.42]; p.fr = [-0.4, 0.14, 0.1 + Math.sin(k * 10) * 0.3]; }
    else { const b = Math.abs(Math.sin((u - 0.58) * 14)) * Math.max(0, 0.86 - u) * 0.6; p.flip = -1.5; p.y = -0.72 + b; p.hl = [0.72, 1.55, 0.06]; p.hr = [-0.7, 1.72, 0.08]; p.fl = [0.34, 0, 0.1]; p.fr = [-0.36, 0.22, 0.24]; p.head = 0.2; p.look = 0.5; }
  },
  slide(p: Pose) { p.flip = -1.08; p.y = -0.6; p.hip = 0.95; p.lean = 0.3; p.fl = [0.12, 0.02, 0.1]; p.fr = [-0.24, 0.42, 0.24]; p.hl = [0.62, 1.7, -0.04]; p.hr = [-0.48, 1.9, 0.1]; p.head = 0.55; },
  charge(p: Pose, ph: number) { Poses.run(p, ph, 12); p.lean = 0.72; p.twist = 0.55; p.hips = 0.1; p.head = -0.4; p.look = -0.4; p.hl = [0.16, 1.26, 0.4]; p.hr = [-0.2, 1.14, 0.42]; },
  cheer(p: Pose, t: number) { const j = Math.abs(Math.sin(t * 5.4)); p.y += j * 0.3; p.hip = 0.93; p.lean = -0.1; p.twist = Math.sin(t * 2.7) * 0.3; p.hl = [0.42, 2.02 + j * 0.08, 0.06]; p.hr = [-0.42, 2.02, 0.06]; p.fl = [0.25, 0, -j * 0.16]; p.fr = [-0.22, j * 0.14, 0.08]; p.head = -0.3; },
  sulk(p: Pose, t: number) { p.hip = 0.91; p.lean = 0.42; p.head = 0.5; p.look = Math.sin(t * 1.6) * 0.35; p.hl = [0.32, 0.86, 0.26]; p.hr = [-0.32, 0.86, 0.26]; p.fl = [0.18, 0, 0.1]; p.fr = [-0.18, 0, -0.1]; },
  point(p: Pose) { p.hip = 0.95; p.lean = -0.08; p.twist = 0.3; p.hl = [0.55, 1.92, 0.42]; p.hr = [-0.4, 1.0, 0.16]; p.fl = [0.26, 0, 0.06]; p.fr = [-0.26, 0, 0]; p.head = -0.2; p.look = 0.15; p.bat = { h: [0.55, 1.98, 0.46], d: [0.45, 0.62, 0.62] }; },
};
function mirror(p: Pose) {
  const f = (a: P3): P3 => [-a[0], a[1], a[2]]; [p.hl, p.hr] = [f(p.hr), f(p.hl)]; [p.fl, p.fr] = [f(p.fr), f(p.fl)]; p.twist = -p.twist; p.look = -p.look; p.roll = -p.roll; if (p.bat) p.bat = { h: f(p.bat.h), d: f(p.bat.d) };
}
