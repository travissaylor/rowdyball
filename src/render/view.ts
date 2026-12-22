import * as THREE from 'three';
import { BASES, basePos, RELEASE_TICK, ZONE, type Fielder, type GameEvent, type Match, type Runner } from '../sim/match';
import { ventOpen } from '../sim/ball';
import { TEAMS } from '../sim/teams';
import type { Player, Team } from '../sim/types';
import { blank, Figures, HAIRS, Poses, SKINS, type Fig } from './figures';
import { Fx } from './fx';
import { Builder, chunk, inkUniforms, printMaterial, at, col } from './print';
import { Stadium } from './stadium';

THREE.ColorManagement.enabled = false;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
interface Snap { bx: number; by: number; bz: number; f: { x: number; z: number; y: number }[]; r: Map<number, number> }
export type CamMode = 'auto' | 'title' | 'orbit';

export class View {
  gl: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(40, 1, 0.3, 1500);
  figs = new Figures(); fx = new Fx(); stadium: Stadium | null = null; match: Match | null = null;
  mode: CamMode = 'auto'; reduced = false; ratio = 1; t = 0; cheer = 0; quality = 2;
  private snap: Snap | null = null; private shake = 0; private pos = new THREE.Vector3(0, 30, 40); private look = new THREE.Vector3(); private fov = 40; private cut = true; private lastCam = '';
  private ball: THREE.Mesh; private shadow: THREE.InstancedMesh; private last = new THREE.Vector3(); private lit = false;
  private zone = new THREE.Group(); private reticle: THREE.Mesh; private marker: THREE.Mesh; private spot: THREE.Mesh; private cross: THREE.Mesh; private ringSel: THREE.Mesh; private ringSel2: THREE.Mesh; private land: THREE.Mesh; private bags: THREE.Mesh[] = []; private stem: THREE.Mesh;
  private phase = new WeakMap<object, number>(); private fig: Fig; private colors = new Map<string, THREE.Color>(); private hop = new WeakMap<object, number>();
  private batProp: { x: number; y: number; z: number; vx: number; vy: number; vz: number; a: number; on: boolean; mesh: THREE.Mesh };
  private ruckus = 0; private cheerUntil = 0; private celebrate: 0 | 1 | -1 = -1;
  w = 1; h = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' }); this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scene.add(this.figs.group, this.fx.group);
    const M = (g: THREE.BufferGeometry, m: THREE.Material, order = 0) => { const o = new THREE.Mesh(g, m); o.renderOrder = order; o.frustumCulled = false; this.scene.add(o); return o; };
    const bg = new Builder().add(new THREE.SphereGeometry(0.13, 14, 10), null, '#fffdf4').add(new THREE.TorusGeometry(0.105, 0.016, 5, 16), at(0.075, 0, 0, 0, Math.PI / 2), '#d8332c').add(new THREE.TorusGeometry(0.105, 0.016, 5, 16), at(-0.075, 0, 0, 0, Math.PI / 2), '#d8332c').build();
    this.ball = M(bg, printMaterial({ fog: 0 }), 4);
    const disc = new Builder().add(new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2), null, '#000000', 0).build();
    this.shadow = new THREE.InstancedMesh(disc, printMaterial({ flat: 0.2 }), 24); this.shadow.frustumCulled = false; this.shadow.renderOrder = 1; this.scene.add(this.shadow);
    const ov = () => printMaterial({ flat: 0.95, overlay: true, double: true }), ring = (r: number, w: number, seg: number, c: string) => new Builder().add(new THREE.RingGeometry(r - w, r, seg), null, c).build();
    const zb = new Builder(), zc = '#fffdf4', { hw, hh } = ZONE; for (const s of [-1, 1]) { zb.box(s * hw, 0, 0, 0.014, hh * 2, 0.002, zc); zb.box(0, s * hh, 0, hw * 2, 0.014, 0.002, zc); }
    this.zone.add(new THREE.Mesh(zb.build(), printMaterial({ flat: 0.85, overlay: true }))); this.zone.position.set(0, ZONE.cy, 0); this.zone.children[0].renderOrder = 20; this.scene.add(this.zone);
    const rg = new Builder().add(new THREE.RingGeometry(0.125, 0.155, 24), null, '#1a1420').add(new THREE.RingGeometry(0.132, 0.148, 24), at(0, 0, 0.001), '#fffdf4'); for (let i = 0; i < 4; i++) rg.add(new THREE.PlaneGeometry(0.03, 0.085), at(Math.sin(i * Math.PI / 2) * 0.17, Math.cos(i * Math.PI / 2) * 0.17, 0.002, 0, 0, i * Math.PI / 2), '#fffdf4');
    this.reticle = M(rg.build(), ov(), 24); this.marker = M(ring(0.12, 0.022, 28, '#ff3b2e'), ov(), 22); this.spot = M(new Builder().add(new THREE.CircleGeometry(0.075, 18), null, '#ff3b2e').build(), printMaterial({ flat: 0.55, overlay: true }), 21);
    const cg = new Builder().box(0, 0, 0, 0.26, 0.03, 0.002, '#ffd23c').box(0, 0, 0, 0.03, 0.26, 0.002, '#ffd23c').add(new THREE.RingGeometry(0.085, 0.11, 4, 1, Math.PI / 4), null, '#ffd23c'); this.cross = M(cg.build(), ov(), 23);
    const flatRing = (r: number, w: number, c: string, n = 26) => new Builder().add(new THREE.RingGeometry(r - w, r, n).rotateX(-Math.PI / 2), null, c).build();
    this.ringSel = M(flatRing(1.35, 0.28, '#fffdf4'), printMaterial({ flat: 0.95, overlay: true }), 2); this.ringSel2 = M(new Builder().add(new THREE.ConeGeometry(0.42, 0.7, 4), at(0, 0, 0, Math.PI), '#ffd23c').build(), printMaterial({ fog: 0 }), 5);
    const lg = new Builder().add(new THREE.RingGeometry(1.5, 1.95, 28).rotateX(-Math.PI / 2), null, '#ff3b2e').box(0, 0, 0, 1.7, 0.01, 0.34, '#ff3b2e', Math.PI / 4).box(0, 0, 0, 1.7, 0.01, 0.34, '#ff3b2e', -Math.PI / 4); this.land = M(lg.build(), printMaterial({ flat: 0.9, overlay: true }), 2);
    this.stem = M(new Builder().box(0, 0.5, 0, 0.07, 1, 0.07, '#fffdf4').build(), printMaterial({ flat: 0.4 }), 2);
    for (let i = 0; i < 4; i++) { const m = M(new Builder().add(chunk(1.5, 0.3, 1.5, 0.4), at(0, 0.1, 0, 0, Math.PI / 4), '#ffd23c').build(), printMaterial({ fog: 0 })); m.position.set(BASES[i].x, 0, -BASES[i].z); this.bags.push(m); }
    this.batProp = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, on: false, mesh: M(new Builder().add(new THREE.CylinderGeometry(0.085, 0.035, 1.05, 10), null, '#e8b36a').build(), printMaterial()) };
    this.fig = { ...blank(), h: 1, w: 1, jersey: col('#fff'), trim: col('#fff'), pants: col('#fff'), skin: col('#fff'), hair: col('#fff'), beard: false, hat: 'brim', glove: 0, squash: 1, hands: col('#fff'), num: 0, crest: 0, gear: false, flap: false };
  }

  setMatch(m: Match) {
    if (!this.stadium || this.stadium.park.id !== m.park.id) { this.stadium?.dispose(); this.stadium = new Stadium(m.park, this.quality); this.scene.add(this.stadium.group); }
    this.match = m; this.snap = null; this.cut = true; this.fx.clear(); this.lit = false; this.celebrate = -1; this.batProp.on = false; this.ruckus = 0;
  }
  resize(w: number, h: number, ratio: number) {
    this.w = w; this.h = h; this.ratio = ratio; this.gl.setPixelRatio(ratio); this.gl.setSize(w, h, false); this.cam.aspect = w / h;
    inkUniforms.uRes.value.set(w * ratio, h * ratio);
  }
  /** Remember positions before a sim step so drawing can blend between steps. */
  capture() {
    const m = this.match!; this.snap = { bx: m.ball.p.x, by: m.ball.p.y, bz: m.ball.p.z, f: m.fielders.map((f) => ({ x: f.x, z: f.z, y: f.y })), r: new Map(m.runners.map((r) => [r.slot, r.p])) };
  }
  bump(n: number) { if (!this.reduced) this.shake = Math.min(1.3, this.shake + n); }
  private C(h: string) { let c = this.colors.get(h); if (!c) this.colors.set(h, (c = col(h))); return c; }

  onEvents(evs: GameEvent[]) {
    const m = this.match!, I = m.park.ink, B = m.ball.p;
    for (const e of evs) {
      const x = e.x ?? B.x, y = e.y ?? B.y, z = -(e.z ?? B.z);
      switch (e.t) {
        case 'crack': this.fx.burst(x, y, z, 8 + e.q! * 26, ['#fffdf4', I.glow, '#ffd23c'], 7 + e.q! * 12, 0.2 + e.q! * 0.18, 10, 0.4); this.bump(e.q! * (e.s === 'power' ? 0.75 : 0.35)); this.cheerUntil = this.t + 0.8 + e.q!; break;
        case 'bunt': this.fx.burst(x, y, z, 5, ['#fffdf4'], 3); break;
        case 'bounce': if (e.q! > 4) this.fx.dust(x, 0, z, 4, I.dirt, 0.6); break;
        case 'wall': this.fx.burst(x, y, z, 10, [I.trim, I.wall], 6, 0.28); this.bump(0.2); break;
        case 'splat': this.fx.burst(x, 0.2, z, 22, ['#54402c', '#6e553a'], 9, 0.4, 20); break;
        case 'vent': this.fx.dust(x, 0, z, 16, '#fff4e0', 2); this.bump(0.25); break;
        case 'bumper': this.fx.burst(x, 1.5, z, 18, ['#ff5fa2', '#8ff0d2', '#ffc94a'], 10); this.bump(0.25); { const b = this.nearest(this.stadium!.bumpers, x, z); if (b) this.hop.set(b, 1); } break;
        case 'overwall': if (m.phase !== 'homer') break; this.fx.burst(x, y, z, 40, [I.glow, '#fffdf4', '#ffd23c'], 16, 0.7, 8, 1); break;
        case 'homer': this.fx.burst(x, y + 1, z, 60, [I.glow, '#fffdf4', '#ffd23c', '#ff3b2e'], 20, 0.9, 9, 1.3); this.bump(0.8); this.cheerUntil = this.t + 4.5; this.celebrate = e.side!; break;
        case 'dive': case 'leap': { const f = m.fielders[m.sel]; if (f) this.fx.dust(f.x, 0, -f.z, 7, I.dirt); break; }
        case 'catch': if (e.q || e.s === 'fly') this.fx.burst(x, y, z, 6 + e.q! * 10, ['#fffdf4', '#ffd23c'], 5 + e.q! * 2, 0.22); if (e.q === 3) { this.cheerUntil = this.t + 2.5; this.bump(0.4); } break;
        case 'bash': this.fx.burst(x, y, z, 34, ['#fffdf4', '#ffd23c', '#ff3b2e'], 13, 0.45); this.fx.dust(x, 0, z, 14, I.dirt, 1.6); this.bump(0.9); this.cheerUntil = this.t + 1.6; break;
        case 'trip': this.fx.dust(x, 0, z, 12, I.dirt, 1.2); this.bump(0.35); break;
        case 'fumble': this.fx.burst(x, y, z, 8, ['#fffdf4', '#ff3b2e'], 6); break;
        case 'hbp': this.fx.burst(-m.hand * 1, 1.4, 0, 24, ['#fffdf4', '#ff3b2e'], 9); this.bump(0.6); break;
        case 'out': if (e.s !== 'CAUGHT') this.fx.dust(x, 0, z, 8, I.dirt); this.cheerUntil = Math.max(this.cheerUntil, this.t + (e.side === 1 ? 0.8 : 0.3)); break;
        case 'ruckus': this.cheerUntil = this.t + 3; this.bump(0.7); this.fx.confetti(0, 10, -20, 60, [I.glow, '#fffdf4', m.teams[e.side!].team.c1, m.teams[e.side!].team.c2]); break;
        case 'strikeout': this.cheerUntil = this.t + (e.side === 1 ? 1.4 : 0.4); break;
        case 'hit': case 'cross': case 'stole': this.cheerUntil = Math.max(this.cheerUntil, this.t + (e.side === 1 ? 1.4 : 0.5)); break;
        case 'final': this.cheerUntil = this.t + 1e6; this.celebrate = m.board.score[0] > m.board.score[1] ? 0 : 1; break;
        case 'side': this.celebrate = -1; break;
      }
    }
  }
  private nearest(o: THREE.Mesh[], x: number, z: number) { return o.slice().sort((a, b) => Math.hypot(a.position.x - x, a.position.z - z) - Math.hypot(b.position.x - x, b.position.z - z))[0]; }

  // ---------------------------------------------------------------- players
  private dress(p: Player, t: Team, glove: 0 | 1 | -1) {
    const f = this.fig; Object.assign(f, blank()); f.h = p.look.h; f.w = p.look.w; f.jersey = this.C(t.c1); f.trim = this.C(t.c2); f.pants = this.C(t.c3); f.skin = this.C(SKINS[p.look.skin]); f.hair = this.C(HAIRS[p.look.hair]); f.beard = p.look.beard; f.hat = t.hat; f.glove = glove; f.squash = 1; f.hands = glove ? f.skin : f.trim; f.num = jerseyNumber(p.name); f.crest = TEAMS.indexOf(t); f.gear = false; f.flap = !glove; return f;
  }
  private put(f: Fig, ruckus: boolean, sh = 0.62) {
    if (this.lastCam === 'trot' && Math.hypot(f.x - this.cam.position.x, f.z - this.cam.position.z) < 5.4) return; // nobody photobombs the trot
    this.figs.draw(f); this.blob(f.x, f.z, sh * f.w); if (ruckus && f.z < 1 && Math.random() < 0.13) this.fx.spark(f.x, f.y, f.z, inkUniforms.uGlow.value); }
  private nSh = 0; private mm = new THREE.Matrix4();
  private blob(x: number, z: number, r: number) { if (this.nSh < 24) this.shadow.setMatrixAt(this.nSh++, this.mm.makeScale(r, 1, r * 0.85).setPosition(x + 0.1, 0.035 + this.nSh * 0.0004, z)); }
  private runPh(o: object, sp: number, dt: number) { const p = (this.phase.get(o) ?? 0) + sp * dt * 1.55; this.phase.set(o, p); return p; }

  private fielder(f: Fielder, i: number, a: number, dt: number) {
    const m = this.match!, s = this.snap?.f[i], g = this.dress(f.pl, m.defT.team, f.pl.arm_ === 'R' ? 1 : -1), hand = f.pl.arm_ === 'R' ? 1 : -1;
    g.x = s ? lerp(s.x, f.x, a) : f.x; g.z = -(s ? lerp(s.z, f.z, a) : f.z); g.y = s ? lerp(s.y, f.y, a) : f.y;
    const sp = Math.hypot(f.vx, f.vz), t = this.t + i * 0.7, face = f.face; g.yaw = Math.PI - face;
    const idle = m.phase !== 'live' && m.phase !== 'homer', home = Math.atan2(-f.x, -f.z);
    if (idle && sp < 1.2) {
      g.yaw = Math.PI - home;
      if (f.pos === 'P') {
        g.yaw = 0;
        if (m.phase === 'windup') Poses.windup(g, Math.min(0.62, m.pt / RELEASE_TICK * 0.62 + (m.pick?.released ? 0 : 0)) + (m.pick?.released ? Math.max(0, m.pt / RELEASE_TICK - 0.62) : Math.max(0, Math.min(0.2, (m.pt - RELEASE_TICK) * 0.02))), hand);
        else if (m.phase === 'pitch') Poses.windup(g, 1 + m.pitch!.t * 0.035, hand); else Poses.windup(g, 0, hand);
      } else if (f.pos === 'C' && !(m.phase === 'result' && m.live) && m.phase !== 'side' && m.phase !== 'final') { g.yaw = Math.PI; g.gear = true; g.x += m.hand * CATCH_X; g.z -= 0.55; Poses.crouch(g, t); if (m.phase === 'pitch') { const p = m.pitch!, u = p.t / p.T; if (u > 0.3) { const k = hand > 0 ? 'hl' : 'hr'; g[k] = [-(p.target.x - m.hand * CATCH_X) / 1.12, Math.max(0.3, p.target.y) / 1.12, 0.72]; } } }
      else if (this.celebrate === m.def && (m.phase === 'final')) Poses.cheer(g, t); else if (m.phase === 'pitch' || m.phase === 'windup') Poses.ready(g, t); else Poses.idle(g, t);
    } else if (f.act === 'dive') Poses.dive(g, 1 - f.t / 20);
    else if (f.act === 'jump') { Poses.reachUp(g); g.fl = [0.2, 0.12, -0.4]; g.fr = [-0.15, 0.3, 0.2]; }
    else if (f.act === 'down') { if (f.t > 26 || this.phase.get(f.pl) === -1) { this.phase.set(f.pl, -1); Poses.tumble(g, 1 - f.t / 72); if (f.t < 3) this.phase.delete(f.pl); } else Poses.prone(g, t); }
    else if (f.act === 'throw') Poses.throw(g, 1 - f.t / 14, hand);
    else if (sp > 1.2) { Poses.run(g, this.runPh(f, sp, dt), sp); if (i === m.sel && m.holder < 0 && m.ball.p.y > 2.2 && Math.hypot(m.ball.p.x - f.x, m.ball.p.z - f.z) < 6) { g.hl = [0.25, 1.98, 0.3]; } }
    else {
      const d = Math.hypot(m.ball.p.x - f.x, m.ball.p.z - f.z), mine = i === m.sel || i === m.live?.receiver;
      if (m.holder === i) Poses.idle(g, t); else if (mine && d < 22 && m.ball.p.y > 1.8 && m.holder < 0) Poses.reachUp(g); else if (mine && d < 9 && m.holder < 0) Poses.scoop(g); else Poses.ready(g, t);
      if (m.live?.throwTo !== undefined && m.live.throwTo >= 0 && mine) { Poses.ready(g, t); const k = hand > 0 ? 'hl' : 'hr'; g[k] = [hand * 0.2, 1.36, 0.85]; g.hip = 0.8; g.lean = 0.3; }
    }
    const has = m.holder === i && m.phase === 'live';
    if (has && f.act === 'run') { g[hand > 0 ? 'hl' : 'hr'] = [hand * 0.16, 1.3, 0.4]; if (sp <= 1.2) g[hand > 0 ? 'hr' : 'hl'] = [-hand * 0.1, 1.24, 0.42]; } // ball and glove up by the chest, ready to throw
    this.put(g, m.defT.ruckus); if (has) this.mitt.copy(this.figs.pocket);
  }

  private batterFig(dt: number, s: number, x: number, z: number) {
    const m = this.match!, g = this.dress(m.batter, m.batT.team, 0), h = m.hand; void dt;
    g.x = x; g.z = z; g.yaw = (h * Math.PI) / 2; const load = m.phase === 'windup' ? Math.min(1, m.pt / 30) : m.phase === 'pitch' ? 1 : 0;
    if (m.duck > 0) { Poses.duck(g, Math.min(1, (40 - m.duck) / 7) * Math.min(1, m.duck / 6), h); g.x -= h * 0.35 * Math.min(1, (40 - m.duck) / 7); }
    else if (m.bunt && s < 0 && (m.phase === 'pitch' || m.phase === 'windup')) Poses.buntPose(g, h);
    else if (m.shot && m.phase === 'ready') { Poses.point(g); g.yaw = Math.PI; }
    else Poses.bat(g, s, this.t, h, m.swing?.kind === 'power', load);
    if (m.phase === 'pitch' && s < 0) { g.x += 0; }
    this.put(g, m.batT.ruckus);
  }

  private runner(r: Runner, a: number, dt: number) {
    const m = this.match!, was = this.snap?.r.get(r.slot) ?? r.p;
    if (r.state === 'scored') return;
    if (r.state === 'run' && r.origin === 0 && r.delay > 0 && r.p === 0 && m.live) { const l = m.live, s = l.bunt ? -1 : 0.35 + Math.min(0.65, l.t / 22); this.batterFig(dt, s, -m.hand * 1.2, 0); return; }
    if (r.state === 'out' && r.outT > 55) return;
    let p = r.p; if (Math.abs(was - p) < 0.2) p = lerp(was, p, a); if (m.phase === 'homer' && r.goal === 4) p = r.p;
    const lead = (m.phase === 'windup' || m.phase === 'pitch') && r.p === r.origin && r.p < 4 ? 0.075 : 0, b = basePos(p + lead), g = this.dress(r.pl, m.batT.team, 0);
    g.x = b.x; g.z = -b.z; if (p < 0.14 && r.origin === 0 && m.phase !== 'homer') g.x += -m.hand * 1.2 * (1 - p / 0.14);
    const n = Math.min(3, Math.floor(p)), A = BASES[n], B = BASES[(n + 1) % 4], dir = r.goal < r.p ? -1 : 1; g.yaw = Math.PI - Math.atan2((B.x - A.x) * dir, (B.z - A.z) * dir);
    const moving = r.state === 'run' && (r.goal !== r.p || m.phase === 'homer'), sp = m.phase === 'homer' ? 7 : m.speedR(r) * (r.sprint ? 1.42 : 1);
    if (r.state === 'out') { if (m.resultText === 'STONEWALLED') Poses.tumble(g, Math.min(1, r.outT / 50)); else Poses.sulk(g, this.t); }
    else if (r.stun > 0) Poses.prone(g, this.t);
    else if (moving && r.delay <= 0) {
      const left = Math.abs(r.goal - r.p), gb = r.goal % 4, heat = m.live && (m.live.throwTo === gb || (m.holder >= 0 && Math.hypot(m.fielders[m.holder].x - BASES[gb].x, m.fielders[m.holder].z - BASES[gb].z) < 5));
      if (r.charge) { Poses.charge(g, this.runPh(r, sp, dt)); if (Math.random() < 0.3) this.fx.dust(g.x, 0, g.z, 1, m.park.ink.dirt, 0.7); }
      else if (heat && left < 0.13 && r.goal > 1) { Poses.slide(g); if (Math.random() < 0.7) this.fx.dust(g.x, 0, g.z, 1, m.park.ink.dirt, 0.9); }
      else { Poses.run(g, this.runPh(r, sp, dt), sp); if (m.phase === 'homer') { g.hl = [0.42, 2.02, 0.1]; g.head = -0.2; } }
    } else { if (lead) { Poses.ready(g, this.t + r.slot); g.yaw = Math.PI - Math.atan2(-b.x, -b.z); } else { Poses.idle(g, this.t + r.slot); g.yaw = Math.PI - Math.atan2(-b.x || 0, -b.z || -1); } }
    this.put(g, m.batT.ruckus);
  }

  // ---------------------------------------------------------------- frame
  render(alpha: number, dt: number, show: { human: [boolean, boolean]; two: boolean; hints: boolean }) {
    const m = this.match; if (!m) return; this.t += dt; const U = inkUniforms, st = this.stadium!;
    U.uTime.value = this.t; const want = this.t < this.cheerUntil ? 1 : 0; this.cheer += (want - this.cheer) * Math.min(1, dt * (want ? 9 : 1.6)); U.uCheer.value = this.reduced ? this.cheer * 0.4 : this.cheer;
    const rk = m.teams[0].ruckus || m.teams[1].ruckus ? 1 : 0; this.ruckus += (rk - this.ruckus) * Math.min(1, dt * 3); U.uRuckus.value = this.reduced ? this.ruckus * 0.35 : this.ruckus;
    st.update(this.t, U.uCheer.value * (m.phase === 'homer' || m.phase === 'final' ? 1 : 0.12));
    m.park.quirks.filter((q) => q.kind === 'vent').forEach((q) => { if (q.kind === 'vent' && ventOpen(m.tick, q.period, q.phase) && Math.random() < 0.4) this.fx.steam(q.x, 0.2, -q.z, '#fff4e0'); });
    for (const b of st.bumpers) { const k = Math.max(0, (this.hop.get(b) ?? 0) - dt * 4); this.hop.set(b, k); b.scale.set(1 + k * 0.25, 1 - k * 0.2, 1 + k * 0.25); }

    // figures
    this.nSh = 0; this.figs.begin();
    const pre = m.phase === 'ready' || m.phase === 'windup' || m.phase === 'pitch' || m.phase === 'intro';
    m.fielders.forEach((f, i) => { if (!(m.o.mode === 'derby' && f.pos !== 'P' && f.pos !== 'C')) this.fielder(f, i, alpha, dt); });
    const sw = m.swing; let s = -1; if (sw && m.pitch) { const lead = sw.pass - sw.t0 || 1, k = m.pitch.t + alpha - sw.t0; s = k < lead ? (k / lead) * 0.35 : 0.35 + Math.min(0.65, (k - lead) / 22); }
    const after = m.phase === 'result' && m.nextStep === 'same' && !m.live; if (pre || after || (m.live?.kind === 'steal' && !m.live.batterDone)) this.batterFig(dt, s, -m.hand * 1.2, 0);
    for (const r of m.runners) this.runner(r, alpha, dt);
    this.figs.end();

    this.drawBall(m, alpha, dt); this.shadow.count = this.nSh; this.shadow.instanceMatrix.needsUpdate = true;
    this.overlays(m, show); this.fx.update(dt); this.camera(m, dt);
    this.gl.render(this.scene, this.cam);
  }

  private mitt = new THREE.Vector3(); private grab = 0; private caught = new THREE.Vector3();
  private drawBall(m: Match, a: number, dt: number) {
    const s = this.snap, b = m.ball.p, far = s ? Math.hypot(b.x - s.bx, b.y - s.by, b.z - s.bz) > 4 : true, x = far ? b.x : lerp(s!.bx, b.x, a), y = far ? b.y : lerp(s!.by, b.y, a), z = -(far ? b.z : lerp(s!.bz, b.z, a));
    const held = m.holder >= 0 && (m.phase === 'live' || m.phase === 'ready' || m.phase === 'windup'), vis = m.phase === 'pitch' || m.phase === 'live' || m.phase === 'homer';
    this.ball.visible = vis; const d = this.cam.position.distanceTo(this.ball.position), inMitt = held && m.phase === 'live', k = m.phase === 'pitch' ? 1.12 : inMitt ? Math.max(1, d / 25) : Math.max(1.3, d / 21);
    if (inMitt) { if (!this.grab) { this.caught.set(x, y, z); if (this.caught.distanceTo(this.ball.position) < 4) this.caught.copy(this.ball.position); } this.grab = Math.min(1, this.grab + dt * 12); this.ball.position.lerpVectors(this.caught, this.mitt, this.grab); } else { this.grab = 0; this.ball.position.set(x, y, z); }
    this.ball.scale.setScalar(k); this.ball.rotation.x += dt * 14; this.ball.rotation.y += dt * 5;
    if (vis && y > -1 && !held) this.blob(x, z, 0.16 * k + Math.min(0.5, y * 0.012));
    this.stem.visible = vis && !held && m.phase === 'live' && y > 3; if (this.stem.visible) { this.stem.position.set(x, 0, z); this.stem.scale.set(k * 0.5, y, k * 0.5); }
    // streak: evenly spaced puffs along the path since the last frame, so speed reads the same at any frame rate
    const fly = vis && !held, P = this.ball.position, hot = m.phase === 'pitch' ? m.pitch!.nasty : m.phase === 'homer' || (!!m.live && m.live.q > 0.72 && m.ball.bounces === 0), gap = fly && this.lit ? P.distanceTo(this.last) : 0;
    if (fly && gap > 0.02 && gap < 9) { const n = Math.min(10, Math.ceil(gap / (0.2 * k))), c = m.phase === 'pitch' ? this.C(hot ? '#ff5a2a' : '#ffffff') : hot ? inkUniforms.uGlow.value : this.C('#ffffff'); for (let i = 0; i < n; i++) { const u = i / n; this.fx.streak(lerp(this.last.x, x, u), lerp(this.last.y, y, u), lerp(this.last.z, z, u), 0.27 * k * (hot ? 1.5 : 0.9), c, hot); } }
    this.last.copy(P); this.lit = fly;
    // flipped bat
    const bp = this.batProp, l = m.live; if (l && l.kind === 'hit' && l.t === 17 && !bp.on) Object.assign(bp, { on: true, x: -m.hand, y: 1.2, z: 0, vx: -m.hand * 2, vy: 7, vz: 1.5, a: 0 }); if (m.phase === 'ready') bp.on = false;
    bp.mesh.visible = bp.on; if (bp.on) { bp.vy -= 16 * dt; bp.x += bp.vx * dt; bp.y += bp.vy * dt; bp.z += bp.vz * dt; if (bp.y < 0.09) { bp.y = 0.09; bp.vx *= 0.8; bp.vz *= 0.8; bp.vy = 0; bp.mesh.rotation.set(Math.PI / 2, 0, bp.a); } else { bp.a += dt * 13; bp.mesh.rotation.set(bp.a, 0, 0.6); } bp.mesh.position.set(bp.x, bp.y, bp.z); }
  }

  private overlays(m: Match, show: { human: [boolean, boolean]; two: boolean }) {
    const atBat = (m.phase === 'ready' || m.phase === 'windup' || m.phase === 'pitch') && this.mode === 'auto', hb = show.human[m.bat], hd = show.human[m.def]; this.zone.visible = atBat && (hb || hd);
    this.reticle.visible = atBat && hb && !m.swing?.done; if (this.reticle.visible) { this.reticle.position.set(m.aim.x, m.aim.y, 0.02); const k = m.timingWindow('contact') / 0.1; this.reticle.scale.setScalar(0.9 + k * 0.32); }
    const p = m.pitch, u = p ? p.t / p.T : 0, reveal = [0, 0.12, 0.3][m.o.difficulty]; const on = atBat && m.phase === 'pitch' && !!p && (hb ? u > reveal : hd) && u < 1.12;
    this.marker.visible = this.spot.visible = on; if (on) { const y = p!.target.y, x = p!.target.x; this.spot.position.set(x, y, 0); this.marker.position.set(x, y, 0.01); this.marker.scale.setScalar(Math.max(0.65, 0.65 + (1 - u) * 4.2)); }
    this.cross.visible = atBat && hd && !hb && m.phase !== 'pitch' && m.o.mode !== 'derby'; if (this.cross.visible) { this.cross.position.set(m.pitchAim.x, m.pitchAim.y, 0.02); const k = m.phase === 'windup' && !m.pick?.released ? 1 + Math.abs(m.pt - RELEASE_TICK) * 0.055 : 1; this.cross.scale.setScalar(k); }
    const live = m.phase === 'live' && !m.live?.endAt && this.mode === 'auto', f = live && hd ? m.fielders[m.sel] : null; this.ringSel.visible = this.ringSel2.visible = !!f;
    if (f) { this.ringSel.position.set(f.x, 0.06, -f.z); this.ringSel.scale.setScalar(1 + Math.sin(this.t * 10) * 0.06); this.ringSel2.position.set(f.x, f.y + 3.5 + Math.sin(this.t * 8) * 0.15, -f.z); this.ringSel2.rotation.y = this.t * 3; }
    const l = m.live, ld = live && l?.kind === 'hit' && l.fly && l.land && l.dist > 14 ? l.land : null; this.land.visible = !!ld; if (ld) { this.land.position.set(ld.x, 0.05, -ld.z); this.land.rotation.y = this.t * 1.5; this.land.scale.setScalar(1 + Math.sin(this.t * 12) * 0.1); }
    this.bags.forEach((b, i) => { b.visible = m.phase === 'live' && m.runners.some((r) => r.state === 'run' && r.goal % 4 === i && r.goal !== r.p); if (b.visible) b.scale.setScalar(1 + Math.sin(this.t * 11) * 0.12); });
  }

  private camera(m: Match, dt: number) {
    const asp = this.w / this.h, P = this.pos, L = this.look, wantP = new THREE.Vector3(), wantL = new THREE.Vector3(); let fov = 40, rate = 7, id = 'bat';
    const vf = (hf: number, min: number) => Math.max(min, Math.min(78, (2 * Math.atan(Math.tan((hf * Math.PI) / 360) / asp) * 180) / Math.PI));
    const b = this.ball.position;
    if (this.mode === 'title' || m.phase === 'final' || m.phase === 'side' || this.mode === 'orbit' || m.phase === 'intro') {
      id = 'orbit'; const s = this.reduced ? 0.02 : 0.06, a = this.mode === 'title' ? Math.sin(this.t * s) * 0.55 : m.phase === 'intro' ? 0.5 - m.pt * 0.004 : 0.45 + Math.sin(this.t * s * 2) * 0.4;
      wantP.set(Math.sin(a) * 27, 7.5 + Math.cos(this.t * s * 1.3) * 1.5, Math.cos(a) * 14 - 8); wantL.set(this.mode === 'title' ? -14 : 0, 5, -48); fov = vf(62, 42); rate = 2.4;
      if (m.phase === 'final' && this.mode === 'auto') { wantP.set(Math.sin(this.t * 0.25) * 14, 5, -16 + Math.cos(this.t * 0.25) * 16); wantL.set(0, 2, -18); }
    } else if (m.phase === 'homer') {
      if (m.pt < 95) { id = 'chase'; const bd = Math.hypot(b.x, b.z) || 1, f = fence(m, b.x / bd, -b.z / bd), cd = f.r - 34, ld = Math.min(bd, f.r + 10); wantP.set((b.x / bd) * cd, f.h + 8, (b.z / bd) * cd); wantL.set((b.x / bd) * ld, Math.min(f.h + 14, Math.max(f.h + 0.5, b.y)), (b.z / bd) * ld); fov = 48; rate = 5; }
      else { id = 'trot'; const r = m.runners.find((q) => q.origin === 0 && q.goal === 4) ?? m.runners[0], q = basePos(r?.p ?? 0), a = this.reduced ? 0.6 : 0.6 + (m.pt - 95) * 0.006; wantP.set(q.x + Math.sin(a) * 7.5, 2.6, -q.z + Math.cos(a) * 7.5); wantL.set(q.x, 1.7, -q.z); fov = vf(46, 38); rate = 9; if (m.o.mode === 'derby') { id = 'bat'; wantP.set(0, 2.9, 6.6); wantL.set(0, 0.62, -9); } }
    } else if (m.phase === 'live' || (m.phase === 'result' && m.live && m.live.kind === 'hit')) {
      id = 'live'; const f = m.fielders[m.sel], tall = asp < 1; let fx = b.x, fz = b.z;
      if (f && show2(m)) { fx = lerp(b.x, f.x, 0.35); fz = lerp(b.z, -f.z, 0.35); }
      const depth = Math.max(0, -fz), up = Math.min(34, Math.max(0, b.y - 2)), hgt = 13.5 + depth * 0.05 + up * 0.62, back = 19.5 + depth * 0.03 + up * 0.95;
      wantL.set(fx * 0.93, 0.5 + up * (m.holder >= 0 ? 1.15 : 0.46), fz - 3.2); wantP.set(fx * (0.9 - Math.min(0.2, depth * 0.002)), hgt * (tall ? 1.35 : 1), fz + back * (tall ? 1.15 : 1)); fov = tall ? 58 : vf(56, 38); rate = 6.5;
    } else { wantP.set(0, 2.9, 6.6); wantL.set(0, 0.62, -9); fov = vf(38, 33); if (asp < 1) { wantP.set(0, 3.1, 6.9); wantL.set(0, 0.35, -6); fov = 52; } }
    if (id !== this.lastCam) { if ((id === 'bat' && this.lastCam !== '') || id === 'trot' || this.lastCam === 'trot' || (id === 'orbit' && this.lastCam === 'live')) this.cut = true; this.lastCam = id; }
    const k = this.cut ? 1 : 1 - Math.exp(-dt * rate); this.cut = false; P.lerp(wantP, k); L.lerp(wantL, k); this.fov = lerp(this.fov, fov, k);
    this.shake = Math.max(0, this.shake - dt * 2.6); const q = this.shake * this.shake * 0.55, t = this.t * 47;
    this.cam.position.set(P.x + Math.sin(t * 1.1) * q, P.y + Math.sin(t * 1.7) * q, P.z); this.cam.fov = this.fov; this.cam.lookAt(L.x + Math.sin(t * 1.3) * q, L.y + Math.cos(t) * q, L.z); this.cam.updateProjectionMatrix(); this.stadium!.sky.position.copy(this.cam.position);
  }
  private pv = new THREE.Vector3();
  /** Field position to CSS pixels, or null when behind the camera. */
  project(x: number, y: number, z: number): { x: number; y: number } | null { const v = this.pv.set(x, y, -z).project(this.cam); return v.z > 1 ? null : { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h }; }
}
/** How far the wall is from home plate in a direction, and its height there. Keeps the homer camera out of the stands. */
function fence(m: Match, dx: number, dz: number) {
  let r = 90, h = 6; for (const w of m.park.walls) { const den = dx * w.nx + dz * w.nz; if (Math.abs(den) < 1e-6) continue; const t = (w.ax * w.nx + w.az * w.nz) / den, ex = w.bx - w.ax, ez = w.bz - w.az, u = ((dx * t - w.ax) * ex + (dz * t - w.az) * ez) / (ex * ex + ez * ez); if (t > 0 && u >= 0 && u <= 1) { r = t; h = w.h; } }
  return { r, h };
}
const show2 = (m: Match) => m.sel >= 0 && m.holder < 0 && m.isHuman(m.def);
/** How far to the open side the catcher sets up, so he never hides the strike zone. */
const CATCH_X = 1.02;
/** Every player keeps one number for life. Single digits are common enough to look right. */
function jerseyNumber(name: string) { let h = 7; for (const c of name) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h % 5 === 0 ? 1 + (h >>> 4) % 9 : 10 + (h >>> 4) % 57; }
