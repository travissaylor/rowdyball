import * as THREE from 'three';
import { Builder, printMaterial } from './print';

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; grow: number; life: number; max: number; g: number; c: THREE.Color; spin: number; flat: boolean }

/** Ink splats, dust, sparks and confetti. One draw call. */
export class Fx {
  private bits: Bit[] = []; private mesh: THREE.InstancedMesh; private a: Float32Array; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  group = new THREE.Group(); amount = 1;
  constructor(private max = 360) {
    const g = new Builder().add(new THREE.IcosahedronGeometry(0.5, 1), null, '#ffffff', 1).build(); this.a = new Float32Array(max * 3); g.setAttribute('iA', new THREE.InstancedBufferAttribute(this.a, 3));
    for (const k of ['iB', 'iC']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3));
    this.mesh = new THREE.InstancedMesh(g, printMaterial({ fig: true, fog: 0 }), max); this.mesh.frustumCulled = false; this.mesh.count = 0; this.group.add(this.mesh);
  }
  private bit(o: Partial<Omit<Bit, 'c'>> & { x: number; y: number; z: number; c: string }) {
    if (this.bits.length >= this.max) this.bits.shift();
    this.bits.push({ vx: 0, vy: 0, vz: 0, s: 0.3, grow: 0, life: 0, max: 0.6, g: 0, spin: Math.random() * 6, flat: false, ...o, c: new THREE.Color(o.c) });
  }
  private r = (a: number, b: number) => a + Math.random() * (b - a);
  dust(x: number, y: number, z: number, n: number, c: string, s = 1) { for (let i = 0; i < n * this.amount; i++) this.bit({ x: x + this.r(-0.4, 0.4), y: y + 0.2, z: z + this.r(-0.4, 0.4), vx: this.r(-2.5, 2.5) * s, vy: this.r(0.6, 2.6) * s, vz: this.r(-2.5, 2.5) * s, s: this.r(0.3, 0.7) * s, grow: 1.1, max: this.r(0.35, 0.7), c }); }
  burst(x: number, y: number, z: number, n: number, cs: string[], sp: number, s = 0.3, g = 14, life = 0.7) { for (let i = 0; i < n * this.amount; i++) { const a = Math.random() * 6.283, b = Math.acos(this.r(-0.5, 1)), v = sp * this.r(0.4, 1); this.bit({ x, y, z, vx: Math.cos(a) * Math.sin(b) * v, vy: Math.cos(b) * v, vz: Math.sin(a) * Math.sin(b) * v, s: s * this.r(0.5, 1.3), g, max: life * this.r(0.6, 1.2), c: cs[i % cs.length] }); } }
  confetti(x: number, y: number, z: number, n: number, cs: string[]) { for (let i = 0; i < n * this.amount; i++) this.bit({ x: x + this.r(-14, 14), y: y + this.r(0, 9), z: z + this.r(-6, 6), vx: this.r(-3, 3), vy: this.r(-3, 0), vz: this.r(-3, 3), s: this.r(0.35, 0.7), g: 1.2, max: this.r(1.4, 2.8), c: cs[i % cs.length], flat: true }); }
  steam(x: number, y: number, z: number, c: string) { this.bit({ x: x + this.r(-1.6, 1.6), y, z: z + this.r(-1.6, 1.6), vy: this.r(6, 12), vx: this.r(-0.6, 0.6), s: this.r(0.5, 1), grow: 1.8, max: this.r(0.5, 0.9), c }); }
  spark(x: number, y: number, z: number, c: string) { if (this.amount > 0) this.bit({ x: x + this.r(-0.5, 0.5), y: y + this.r(0.3, 1.9), z: z + this.r(-0.5, 0.5), vy: this.r(2, 4.5), s: this.r(0.12, 0.3), grow: -0.2, max: this.r(0.25, 0.5), c }); }
  update(dt: number) {
    let n = 0;
    this.bits = this.bits.filter((b) => (b.life += dt) < b.max);
    for (const b of this.bits) {
      b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.grow > 0) { b.vx *= 0.94; b.vz *= 0.94; } if (b.y < 0.05 && b.g > 0) { b.y = 0.05; b.vy = 0; b.vx *= 0.8; b.vz *= 0.8; }
      const u = b.life / b.max, k = b.s * (1 + b.grow * u) * (u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1); b.spin += dt * 7;
      this.m.compose(this.p.set(b.x, b.y, b.z), this.q.setFromEuler(this.e.set(b.spin, b.spin * 0.7, 0)), this.s.set(k, b.flat ? k * 0.12 : k, k)); this.mesh.setMatrixAt(n, this.m); b.c.toArray(this.a, n * 3); n++;
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.geometry.getAttribute('iA').needsUpdate = true;
  }
  clear() { this.bits = []; }
}
