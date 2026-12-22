import * as THREE from 'three';
import { Builder, printMaterial, softMaterial } from './print';

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; life: number; max: number; g: number; c: THREE.Color; spin: number; flat: boolean }
interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; grow: number; life: number; max: number; g: number; a: number; c: THREE.Color }

/** A pool of camera-facing soft sprites. One draw call each. */
class Soft {
  list: Puff[] = []; mesh: THREE.Mesh; private s: Float32Array; private t: Float32Array; private g: THREE.InstancedBufferGeometry;
  constructor(private max: number, add: boolean) {
    const q = new THREE.PlaneGeometry(1, 1), g = (this.g = new THREE.InstancedBufferGeometry()); g.index = q.index; g.setAttribute('position', q.getAttribute('position'));
    this.s = new Float32Array(max * 4); this.t = new Float32Array(max * 4); for (const [k, a] of [['iS', this.s], ['iT', this.t]] as const) { const b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); }
    this.mesh = new THREE.Mesh(g, softMaterial(add)); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 8 : 7; g.instanceCount = 0;
  }
  push(p: Puff) { if (this.list.length >= this.max) this.list.shift(); this.list.push(p); }
  update(dt: number) {
    this.list = this.list.filter((p) => (p.life += dt) < p.max); let n = 0;
    for (const p of this.list) {
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const f = Math.pow(0.12, dt); p.vx *= f; p.vz *= f; if (p.y < 0.1) p.y = 0.1;
      const u = p.life / p.max; this.s.set([p.x, p.y, p.z, p.s * (1 + p.grow * u)], n * 4); this.t.set([p.c.r, p.c.g, p.c.b, p.a * Math.min(1, u * 12) * (1 - u) * (1 - u * 0.4)], n * 4); n++;
    }
    this.g.instanceCount = n; this.g.getAttribute('iS').needsUpdate = true; this.g.getAttribute('iT').needsUpdate = true; this.mesh.visible = n > 0;
  }
}

/** Dust, smoke, sparks, chips and confetti. */
export class Fx {
  private bits: Bit[] = []; private mesh: THREE.InstancedMesh; private a: Float32Array; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  private smoke = new Soft(260, false); private glow = new Soft(240, true); group = new THREE.Group(); amount = 1;
  constructor(private max = 320) {
    const g = new Builder().add(new THREE.BoxGeometry(0.8, 0.8, 0.8), null, '#ffffff', 1).build(); this.a = new Float32Array(max * 3); g.setAttribute('iA', new THREE.InstancedBufferAttribute(this.a, 3));
    for (const k of ['iB', 'iC']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3));
    this.mesh = new THREE.InstancedMesh(g, printMaterial({ fig: true, fog: 0 }), max); this.mesh.frustumCulled = false; this.mesh.count = 0; this.group.add(this.mesh, this.smoke.mesh, this.glow.mesh);
  }
  private bit(o: Partial<Omit<Bit, 'c'>> & { x: number; y: number; z: number; c: string }) {
    if (this.bits.length >= this.max) this.bits.shift();
    this.bits.push({ vx: 0, vy: 0, vz: 0, s: 0.3, life: 0, max: 0.6, g: 0, spin: Math.random() * 6, flat: false, ...o, c: new THREE.Color(o.c) });
  }
  private puff(to: Soft, o: Partial<Omit<Puff, 'c'>> & { x: number; y: number; z: number; c: string | THREE.Color }) { to.push({ vx: 0, vy: 0, vz: 0, s: 1, grow: 1, life: 0, max: 0.6, g: 0, a: 0.6, ...o, c: new THREE.Color(o.c) }); }
  private r = (a: number, b: number) => a + Math.random() * (b - a);
  dust(x: number, y: number, z: number, n: number, c: string, s = 1) { for (let i = 0; i < n * this.amount; i++) this.puff(this.smoke, { x: x + this.r(-0.4, 0.4), y: y + 0.25, z: z + this.r(-0.4, 0.4), vx: this.r(-4, 4) * s, vy: this.r(0.5, 2.4) * s, vz: this.r(-4, 4) * s, s: this.r(0.7, 1.4) * s, grow: 1.6, max: this.r(0.45, 1), a: 0.62, c }); }
  burst(x: number, y: number, z: number, n: number, cs: string[], sp: number, s = 0.3, g = 14, life = 0.7) {
    this.flash(x, y, z, s * 7, cs[0]);
    for (let i = 0; i < n * this.amount; i++) {
      const a = Math.random() * 6.283, b = Math.acos(this.r(-0.5, 1)), v = sp * this.r(0.4, 1), o = { x, y, z, vx: Math.cos(a) * Math.sin(b) * v, vy: Math.cos(b) * v, vz: Math.sin(a) * Math.sin(b) * v, g, max: life * this.r(0.6, 1.2), c: cs[i % cs.length] };
      if (i % 3) this.puff(this.glow, { ...o, s: s * this.r(0.8, 1.7), grow: -0.7, a: 1 }); else this.bit({ ...o, s: s * this.r(0.2, 0.5) });
    }
  }
  flash(x: number, y: number, z: number, s: number, c: string | THREE.Color) { this.puff(this.glow, { x, y, z, s, grow: 0.9, max: 0.16, a: 0.9, c }); }
  confetti(x: number, y: number, z: number, n: number, cs: string[]) { for (let i = 0; i < n * this.amount; i++) this.bit({ x: x + this.r(-14, 14), y: y + this.r(0, 9), z: z + this.r(-6, 6), vx: this.r(-3, 3), vy: this.r(-3, 0), vz: this.r(-3, 3), s: this.r(0.25, 0.45), g: 1.2, max: this.r(1.4, 2.8), c: cs[i % cs.length], flat: true }); }
  steam(x: number, y: number, z: number, c: string) { this.puff(this.smoke, { x: x + this.r(-1.6, 1.6), y, z: z + this.r(-1.6, 1.6), vy: this.r(7, 13), vx: this.r(-0.6, 0.6), s: this.r(1.4, 2.4), grow: 2, max: this.r(0.6, 1.1), a: 0.5, c }); }
  spark(x: number, y: number, z: number, c: string | THREE.Color) { if (this.amount > 0) this.puff(this.glow, { x: x + this.r(-0.35, 0.35), y: y + this.r(0.3, 1.9), z: z + this.r(-0.35, 0.35), vy: this.r(1.4, 3.6), s: this.r(0.3, 0.75), grow: -0.6, max: this.r(0.3, 0.6), a: 0.55, c }); }
  /** One link of the streak behind a moving ball. Hot balls burn. */
  streak(x: number, y: number, z: number, s: number, c: THREE.Color, hot: boolean) { this.puff(hot ? this.glow : this.smoke, { x, y, z, s, grow: hot ? -0.55 : 0.4, max: hot ? 0.34 : 0.42, a: hot ? 0.85 : 0.34, c }); if (hot && Math.random() < 0.35) this.puff(this.smoke, { x, y, z, s: s * 0.8, grow: 2.2, max: 0.7, a: 0.2, c: '#3a3434' }); }
  update(dt: number) {
    let n = 0; this.smoke.update(dt); this.glow.update(dt);
    this.bits = this.bits.filter((b) => (b.life += dt) < b.max);
    for (const b of this.bits) {
      b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0.05 && b.g > 0) { b.y = 0.05; b.vy = 0; b.vx *= 0.8; b.vz *= 0.8; }
      const u = b.life / b.max, k = b.s * (u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1); b.spin += dt * 7;
      this.m.compose(this.p.set(b.x, b.y, b.z), this.q.setFromEuler(this.e.set(b.spin, b.spin * 0.7, 0)), this.s.set(k, b.flat ? k * 0.08 : k, k)); this.mesh.setMatrixAt(n, this.m); b.c.toArray(this.a, n * 3); n++;
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.geometry.getAttribute('iA').needsUpdate = true;
  }
  clear() { this.bits = []; this.smoke.list = []; this.glow.list = []; }
}
