import { think, newBrain, type Brain } from './ai';
import { DT, BALL_R, predict, stepBall, throwVel, type Ball } from './ball';
import { parkById, type Park } from './parks';
import { applyCall, applyRuns, clearCount, countRuns, endHalf, newBoard, walkBases, type Board } from './rules';
import { Rng } from './rng';
import { PITCH_INFO, teamById } from './teams';
import { emptyPad, type Difficulty, type Pad, type PitchId, type Player, type Pos, type Side, type Team, type V3 } from './types';

// ---------------------------------------------------------------- field constants
export const BASES: readonly { x: number; z: number }[] = [{ x: 0, z: 0 }, { x: 17, z: 17 }, { x: 0, z: 34 }, { x: -17, z: 17 }];
export const BASE_LEN = 24.04;
export const MOUND = { x: 0, z: 15.5 };
export const ZONE = { cx: 0, cy: 0.92, hw: 0.31, hh: 0.38 };
/** How far the batter's sight can travel from the middle, and how fast it slides, in meters and meters per second. */
export const AIM_X = 0.4, AIM_Y = 0.46, AIM_SPEED = 1.15;
export const RELEASE_TICK = 34, SLOPPY_TICK = 50;
export const COST = { wallop: 25, nasty: 20, bash: 25, trip: 20, sprint: 20, cannon: 10 };
export const RACKET_MAX = 4;
export const SWING_DELAY = { contact: 5, power: 7 };

export const basePos = (p: number): { x: number; z: number } => {
  const c = Math.max(0, Math.min(4, p)), i = Math.min(3, Math.floor(c)), f = c - i;
  const a = BASES[i], b = BASES[(i + 1) % 4];
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f };
};

export type Mode = 'game' | 'derby' | 'practice';
export type Drill = 'bat' | 'pitch' | 'field';
export interface MatchOpts {
  seed: number; away: string; home: string; park: string; innings: number; difficulty: Difficulty;
  human: [boolean, boolean]; mode?: Mode; drill?: Drill; mercy?: number;
}

export type Phase = 'intro' | 'ready' | 'windup' | 'pitch' | 'live' | 'homer' | 'result' | 'side' | 'final';

export interface Fielder {
  pl: Player; pos: Pos; x: number; z: number; y: number; vx: number; vz: number; face: number;
  hx: number; hz: number; cover: number; act: 'run' | 'dive' | 'jump' | 'down' | 'throw'; t: number; dx: number; dz: number; jumpH: number;
}
export interface Runner {
  pl: Player; slot: number; p: number; origin: number; goal: number; state: 'run' | 'out' | 'scored';
  delay: number; stun: number; auto: boolean; hold: boolean; retag: boolean; sprint: boolean; charge: boolean; steal: boolean; outT: number; dir: number;
}
export interface Pitch {
  id: PitchId; from: V3; target: { x: number; y: number }; bx: number; by: number; k: number; T: number; t: number;
  nasty: boolean; brush: boolean; grade: 'painted' | 'ok' | 'sloppy'; hand: number;
}
export interface Swing { kind: 'contact' | 'power'; t0: number; pass: number; wallop: boolean; done: boolean }
export interface Live {
  kind: 'hit' | 'steal'; t: number; status: '?' | 'fair' | 'foul'; fly: boolean; caught: boolean; outs: number;
  third: { force: boolean; at: number } | null; scoredAt: number[]; error: boolean; settle: number;
  path: V3[]; pathT: number; firstBounce: number; throwTo: number; throwT: number; receiver: number; thrower: number;
  infieldFly: boolean; robbable: boolean; land: V3 | null; dist: number; forceOuts: number; batterDone: boolean; endAt: number; q: number; bunt: boolean; ruleDouble: boolean;
}
export interface PStat { ab: number; h: number; hr: number; k: number; bb: number; r: number; rbi: number }
export interface TeamState {
  team: Team; order: number; reliever: boolean; arm: number; mischief: number; racket: number; ruckus: boolean; hush: number;
  hits: number; errors: number; hr: number; ks: number; steals: number; bashes: number; warnings: number; stats: PStat[]; longest: number; derby: number; derbyOuts: number;
}
export type GameEvent = { t: string; side?: Side; x?: number; y?: number; z?: number; n?: number; s?: string; q?: number; name?: string };

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const POS: Pos[] = ['P', 'C', '1B', '2B', 'SS', '3B', 'LF', 'CF', 'RF'];

export class Match {
  readonly o: Required<MatchOpts>;
  rng: Rng; park: Park; board: Board; teams: [TeamState, TeamState];
  phase: Phase = 'intro'; pt = 0; tick = 0;
  pads: [Pad, Pad] = [emptyPad(), emptyPad()];
  prev: [Pad, Pad] = [emptyPad(), emptyPad()];
  brains: [Brain, Brain] = [newBrain(), newBrain()];
  events: GameEvent[] = [];
  wind: V3;
  // at bat
  batter!: Player; bases: (Runner | null)[] = [null, null, null];
  aim = { x: 0, y: ZONE.cy }; private aimHeld = 0; pitchAim = { x: 0, y: ZONE.cy };
  pick: { id: PitchId; btn: 's' | 'e' | 'n' | 'w'; brush: boolean; released: number } | null = null;
  pitch: Pitch | null = null; swing: Swing | null = null; bunt = false; duck = 0; rattled = false; shot = false; lastPitch: PitchId | null = null; repeat = 0;
  feedback: { timing: number; height: number; grade: string; at: number } | null = null;
  // in play
  ball: Ball = { p: { x: 0, y: 1, z: 15 }, v: { x: 0, y: 0, z: 0 }, spin: 0, bounces: 0, over: null, rolling: false };
  live: Live | null = null; fielders: Fielder[] = []; runners: Runner[] = [];
  holder = -1; holdT = 0; sel = -1; chaser = -1; manualT = 0; buf = -1; bufT = 0; pend: { base: number; at: number; boost: boolean } | null = null;
  resultText = ''; wasHomer = false; derbyLast = 0; timeouts = 0; pitches = 0; nextStep: 'batter' | 'same' = 'batter';

  constructor(o: MatchOpts) {
    this.o = { mode: 'game', drill: 'bat', mercy: 0, ...o };
    this.rng = new Rng(o.seed); this.park = parkById(o.park); this.wind = { ...this.park.wind };
    this.board = newBoard(o.innings, this.o.mercy);
    const mk = (id: string): TeamState => ({
      team: teamById(id), order: 0, reliever: false, arm: 100, mischief: 40, racket: 0, ruckus: false, hush: 0,
      hits: 0, errors: 0, hr: 0, ks: 0, steals: 0, bashes: 0, warnings: 0, longest: 0, derby: 0, derbyOuts: 0,
      stats: Array.from({ length: 9 }, () => ({ ab: 0, h: 0, hr: 0, k: 0, bb: 0, r: 0, rbi: 0 })),
    });
    this.teams = [mk(o.away), mk(o.home)];
    if (this.o.mode === 'derby') for (const t of this.teams) t.order = t.team.lineup.reduce((b, p, i, a) => (p.pow > a[b].pow ? i : b), 0); // send up the slugger
    this.setDefense(); this.setBatter();
  }

  // ---------------------------------------------------------------- helpers
  get bat(): Side { return this.board.half; }
  get def(): Side { return (1 - this.board.half) as Side; }
  get batT() { return this.teams[this.bat]; }
  get defT() { return this.teams[this.def]; }
  get pitcher(): Player { const t = this.defT; return t.reliever ? t.team.reliever : t.team.lineup.find((p) => p.pos === 'P')!; }
  get hand() { return this.batter.bat === 'R' ? 1 : -1; }
  isHuman(s: Side) { return this.o.human[s]; }
  emit(t: string, e: Omit<GameEvent, 't'> = {}) { this.events.push({ t, ...e }); }
  pressed(s: Side, k: keyof Pad) { return !!this.pads[s][k] && !this.prev[s][k]; }
  skill(s: Side) { return this.isHuman(s) ? [1, 0.75, 0.55][this.o.difficulty] : 0; }

  spend(s: Side, n: number) {
    const t = this.teams[s];
    if (t.ruckus) return true;
    if (t.mischief < n) return false;
    t.mischief -= n; return true;
  }
  gain(s: Side, n: number) { const t = this.teams[s]; t.mischief = clamp(t.mischief + n, 0, 100); }

  /** Loud plays add Racket. Four in a row without an answer starts a Ruckus. The other side can hush it with two of its own. */
  racket(s: Side, n = 1) {
    if (this.o.mode === 'practice') return;
    const t = this.teams[s], other = this.teams[1 - s];
    if (other.ruckus) {
      if (++other.hush >= 2) { other.ruckus = false; other.racket = 0; other.hush = 0; this.emit('hush', { side: (1 - s) as Side }); }
    } else other.racket = Math.max(0, other.racket - 1);
    if (t.ruckus) { t.hush = Math.max(0, t.hush - 1); return; }
    t.racket = Math.min(RACKET_MAX, t.racket + n);
    if (t.racket >= RACKET_MAX) { t.ruckus = true; t.hush = 0; t.mischief = 100; this.emit('ruckus', { side: s }); }
  }

  private setDefense() {
    const t = this.defT, wallAt = (deg: number) => {
      const f = this.park.fence; for (let i = 1; i < f.length; i++) if (deg <= f[i][0]) { const u = (deg - f[i - 1][0]) / (f[i][0] - f[i - 1][0]); return f[i - 1][1] + (f[i][1] - f[i - 1][1]) * u; }
      return f[f.length - 1][1];
    };
    const at = (deg: number, k: number) => { const r = wallAt(deg) * k; return [Math.sin(deg * Math.PI / 180) * r, Math.cos(deg * Math.PI / 180) * r]; };
    const spots: Record<Pos, number[]> = {
      P: [MOUND.x, MOUND.z], C: [0, -2.2], '1B': [15.5, 23], '2B': [8.5, 32.5], SS: [-9, 32], '3B': [-15.5, 22.5],
      LF: at(-27, 0.72), CF: at(0, 0.74), RF: at(27, 0.72),
    };
    this.fielders = POS.map((pos) => {
      const pl = pos === 'P' ? this.pitcher : t.team.lineup.find((p) => p.pos === pos)!;
      const [x, z] = spots[pos];
      return { pl, pos, x, z, y: 0, vx: 0, vz: 0, face: 0, hx: x, hz: z, cover: -1, act: 'run', t: 0, dx: 0, dz: 0, jumpH: 0 };
    });
    this.sel = -1; this.holder = 0;
  }

  private setBatter() {
    const t = this.batT;
    this.batter = t.team.lineup[t.order % 9];
    clearCount(this.board); this.rattled = false; this.shot = false; this.lastPitch = null; this.repeat = 0;
    if (this.park.gusty) { const a = this.rng.range(0, Math.PI * 2), m = this.rng.range(1, 4.5); this.wind = { x: Math.cos(a) * m, y: 0, z: Math.sin(a) * m }; }
    this.toReady();
  }

  private toReady() {
    if (this.o.mode === 'practice') {
      this.board.outs = 0; this.board.score = [0, 0];
      if (this.o.drill === 'field') {
        this.bases = [null, null, null];
        const n = this.rng.int(3);
        for (let i = 0; i < n; i++) { const s = (this.batT.order + 3 + i) % 9; this.bases[i] = this.newRunner(this.batT.team.lineup[s], s, i + 1); }
      } else if (this.o.drill === 'bat') this.bases = [null, null, null];
    }
    this.go('ready'); this.pitch = null; this.swing = null; this.bunt = false; this.duck = 0; this.live = null; this.pick = null; this.wasHomer = false;
    this.aim = { x: 0, y: ZONE.cy }; this.pitchAim = { x: 0, y: ZONE.cy }; this.holder = 0; this.holdT = 0; this.buf = -1; this.pend = null;
    this.runners = this.bases.filter((r): r is Runner => !!r);
    for (const r of this.runners) Object.assign(r, { goal: r.p, origin: r.p, state: 'run', stun: 0, auto: true, hold: false, retag: false, sprint: false, charge: false, steal: false, delay: 0, dir: 0 });
    for (const f of this.fielders) { Object.assign(f, { act: 'run', t: 0, y: 0, vx: 0, vz: 0, cover: -1 }); }
    this.brains[0].plan = null; this.brains[1].plan = null; this.brains[0].wait = 0; this.brains[1].wait = 0;
    this.sel = -1;
  }
  private newRunner(pl: Player, slot: number, p: number): Runner {
    return { pl, slot, p, origin: p, goal: p, state: 'run', delay: 0, stun: 0, auto: true, hold: false, retag: false, sprint: false, charge: false, steal: false, outT: 0, dir: 0 };
  }
  private go(p: Phase) { this.phase = p; this.pt = 0; }

  // ---------------------------------------------------------------- main step
  step(human: [Pad, Pad]) {
    this.events.length = 0;
    if (this.phase === 'final') return;
    this.tick++; this.pt++;
    this.prev = this.pads;
    this.pads = [0, 1].map((s) => (this.isHuman(s as Side) ? { ...human[s] } : think(this, s as Side))) as [Pad, Pad];
    for (const t of this.teams) if (t.ruckus) t.mischief = Math.min(100, t.mischief + 0.6); else if (this.phase !== 'result') t.mischief = Math.min(100, t.mischief + 0.012);
    if (this.o.mode === 'practice') for (const t of this.teams) t.mischief = Math.min(100, t.mischief + 0.3);
    const skip = (this.isHuman(0) && (this.pressed(0, 's') || this.pressed(0, 'go'))) || (this.isHuman(1) && (this.pressed(1, 's') || this.pressed(1, 'go')));
    switch (this.phase) {
      case 'intro': if (this.pt > 150 || (skip && this.pt > 20)) this.go('ready'); break;
      case 'ready': case 'windup': this.stepWindup(); break;
      case 'pitch': this.stepPitch(); break;
      case 'live': this.stepLive(); break;
      case 'homer': this.stepHomer(skip); break;
      case 'result': this.moveHome(); if (this.pt > (this.o.mode === 'practice' ? 50 : 74) || (skip && this.pt > 18)) this.afterResult(); break;
      case 'side': if (this.pt > 130 || (skip && this.pt > 25)) { this.setDefense(); this.setBatter(); } break;
    }
  }

  private moveHome() {
    for (const f of this.fielders) { f.y = 0; if (f.act !== 'down') { f.act = 'run'; this.steer(f, f.hx, f.hz, 9); this.moveF(f); } else if (--f.t <= 0) f.act = 'run'; }
    for (const r of this.runners) if (r.state === 'run' && Math.abs(r.p - r.goal) > 0.001) r.p += clamp(r.goal - r.p, -0.02, 0.02);
  }

  // ---------------------------------------------------------------- pitcher and batter
  private commonAtBat() {
    const b = this.pads[this.bat];
    // The sight slides while the stick is held and stays where it is left. It starts gently, so a tap is a nudge.
    const push = Math.min(1, Math.hypot(b.x, b.y)); this.aimHeld = push > 0.05 ? this.aimHeld + 1 : 0;
    const sp = AIM_SPEED * DT * Math.min(1, 0.45 + this.aimHeld * 0.07);
    this.aim.x = clamp(this.aim.x + clamp(b.x, -1, 1) * sp, -AIM_X, AIM_X); this.aim.y = clamp(this.aim.y + clamp(b.y, -1, 1) * sp, ZONE.cy - AIM_Y, ZONE.cy + AIM_Y);
    this.bunt = b.w && !this.swing;
  }

  private stepWindup() {
    const d = this.def, dp = this.pads[d], b = this.bat;
    this.commonAtBat(); this.moveHome();
    // batting side: call your shot, order a steal
    if (!this.shot && this.phase === 'ready' && this.o.mode === 'game' && this.pressed(b, 'n')) { this.shot = true; this.emit('callshot', { side: b, name: this.batter.name }); }
    if (this.o.mode !== 'derby') {
      if (this.pressed(b, 'go')) this.orderSteal();
      if (this.pressed(b, 'back')) for (const r of this.runners) if (r.steal && r.p === r.origin) { r.steal = false; this.emit('stealoff'); }
    }
    // pitching side
    this.pitchAim.x = clamp(this.pitchAim.x + dp.x * 1.5 * DT, -0.52, 0.52);
    this.pitchAim.y = clamp(this.pitchAim.y + dp.y * 1.6 * DT, 0.3, 1.55);
    if (this.fungo) this.pitchAim = { x: 0, y: ZONE.cy };
    if (this.phase === 'ready') {
      if (this.pt < 24) return;
      if (this.pressed(d, 'back') && this.o.mode === 'game' && this.runners.length) { this.pickoff(); return; }
      if (this.o.mode === 'derby' || this.fungo) { if (this.pt > 50) { this.pick = { id: 'heater', btn: 's', brush: false, released: 30 }; this.go('windup'); } return; }
      const set = this.pitcher.pitches;
      const btn = (['s', 'e', 'w', 'n'] as const).find((k) => this.pressed(d, k));
      if (btn) this.pick = { id: set[{ s: 0, e: 1, w: 2, n: 3 }[btn]], btn, brush: false, released: 0 };
      else if (this.pressed(d, 'go')) this.pick = { id: 'heater', btn: 's', brush: true, released: 30 };
      if (this.pick) { this.go('windup'); this.emit('windup'); }
      return;
    }
    const pk = this.pick!;
    for (const r of this.runners) if (r.steal && this.pt > 12) { r.goal = r.origin + 1; this.moveRunner(r); }
    if (!pk.released && !dp[pk.btn]) pk.released = Math.max(1, this.pt);
    if (pk.released && this.pt >= Math.max(RELEASE_TICK, pk.released)) this.release(Math.abs(pk.released - RELEASE_TICK) <= 4 && !pk.brush ? 'painted' : 'ok');
    else if (!pk.released && this.pt >= SLOPPY_TICK) this.release('sloppy');
  }

  private orderSteal() {
    const free = this.runners.filter((r) => !r.steal).sort((a, b) => b.p - a.p);
    const r = free.find((q) => q.p < 3 && !this.runners.some((o) => o !== q && o.p === q.p + 1 && !o.steal));
    if (r) { r.steal = true; this.emit('stealon', { side: this.bat, name: r.pl.name }); }
  }

  private pickoff() {
    const r = this.runners.slice().sort((a, b) => (b.steal ? 10 : 0) + b.p - (a.steal ? 10 : 0) - a.p)[0];
    this.startLive('steal'); this.holder = 0; this.holdT = 20; this.ball.p = { x: 0, y: 1.7, z: 15 };
    for (const q of this.runners) if (q.steal) q.goal = q.origin + 1;
    this.pend = { base: r.origin % 4, at: this.tick + 6, boost: false };
    this.sel = 0;
  }

  private release(grade: Pitch['grade']) {
    const t2 = this.batT, pl = this.pitcher, T0 = [0.98, 0.8, 0.68][this.o.difficulty], pk = this.pick!, info = PITCH_INFO[pk.id], t = this.defT, derby = this.o.mode === 'derby';
    const nasty = !derby && !pk.brush && this.pads[this.def].boost && this.spend(this.def, COST.nasty);
    const tired = clamp((35 - t.arm) / 35, 0, 1);
    const hand = pl.arm_ === 'R' ? 1 : -1;
    let sig = grade === 'painted' ? 0.025 : grade === 'ok' ? 0.05 + (10 - pl.ctl) * 0.009 : 0.13;
    sig *= 1 + tired * 0.8; if (derby) sig = 0.02; // the contest starts as a lob and tightens with every homer
    const target = derby ? { x: this.rng.range(-0.16, 0.16), y: ZONE.cy + this.rng.range(-0.18, 0.2) } : { ...this.pitchAim };
    if (grade === 'sloppy') { target.x *= 0.5; target.y = ZONE.cy + (target.y - ZONE.cy) * 0.5; }
    target.x += this.rng.gauss(sig); target.y = Math.max(0.2, target.y + this.rng.gauss(sig));
    if (pk.brush) { target.x = -this.hand * this.rng.range(0.72, 0.95); target.y = this.rng.range(1.35, 1.8); this.emit('brush', { side: this.def }); }
    const pw = 0.75 + pl.junk * 0.045, mv = pw * (nasty ? 1.45 : 1) * (t.ruckus ? 1.15 : 1) * (1 - tired * 0.35);
    let time = T0 * info.time * (1.07 - pl.heat * 0.014) * (nasty ? 0.86 : 1) * (t.ruckus ? 0.95 : 1) * (1 + tired * 0.12);
    if (pk.brush) time = T0 * 0.95;
    if (derby) time = Math.max(0.55, 0.95 - t2.derby * 0.018);
    const T = Math.max(26, Math.round(time * 60));
    this.pitch = { id: pk.id, from: { x: -0.55 * hand, y: 2.05, z: 14.4 }, target, bx: pk.brush || derby ? 0 : info.bx * hand * mv, by: pk.brush || derby ? 0 : info.by * mv, k: info.k, T, t: 0, nasty, brush: pk.brush, grade, hand };
    this.repeat = this.lastPitch === pk.id ? this.repeat + 1 : 0; this.lastPitch = pk.id;
    t.arm = Math.max(0, t.arm - (nasty ? 2.4 : 1.25)); this.pitches++;
    this.holder = -1; this.swing = null; this.duck = 0; this.go('pitch');
    this.emit('pitch', { s: pk.id, side: this.def, q: nasty ? 1 : 0 });
    this.ball.p = this.pitchPos(0); this.ball.bounces = 0; this.ball.over = null;
  }

  /** Where the current pitch is, t ticks after release. */
  pitchPos(t: number): V3 {
    const p = this.pitch!; let u = t / p.T;
    const z = p.from.z * (1 - (p.id === 'molasses' && u < 1 ? 1 - Math.pow(1 - u, 1.25) * 1 : u));
    const b = Math.pow(Math.max(0, u), p.k); u = Math.max(0, u);
    let x = p.from.x + (p.target.x - p.bx - p.from.x) * u + p.bx * b;
    let y = p.from.y + (p.target.y - p.by - p.from.y) * u + p.by * b;
    if (p.id === 'moth' && u < 1) { const w = (1 - u) * (p.nasty ? 0.42 : 0.28); x += Math.sin(t * 0.42) * w; y += Math.cos(t * 0.31) * w * 0.6; }
    return { x, y, z };
  }

  /** The fielding drill serves up a ball in play every time, so nobody has to pitch or wait out a count. */
  get fungo() { return this.o.mode === 'practice' && this.o.drill === 'field'; }
  private stepFungo(p: Pitch) {
    if (p.t === p.T - 5) { this.swing = { kind: 'contact', t0: p.t, pass: p.T, wallop: false, done: true }; this.emit('swing', { q: 0, s: 'contact' }); }
    if (p.t < p.T) return;
    const r = this.rng, fly = r.chance(0.4), ev = fly ? r.range(24, 37) : r.range(20, 34);
    this.launch(ev, r.range(-40, 40) * Math.PI / 180, (fly ? r.range(24, 48) : r.range(-12, 11)) * Math.PI / 180, 0.6, false);
    this.emit('crack', { q: 0.6, n: ev, s: 'contact', x: this.ball.p.x, y: this.ball.p.y, z: this.ball.p.z, side: this.bat });
  }

  private stepPitch() {
    const p = this.pitch!, b = this.bat, bp = this.pads[b];
    this.commonAtBat(); p.t++;
    this.ball.p = this.pitchPos(p.t);
    if (this.fungo) { this.stepFungo(p); return; }
    for (const r of this.runners) if (r.goal !== r.p) this.moveRunner(r);
    if (!this.swing && this.duck <= 0) {
      if (this.pressed(b, 'back')) { this.duck = 40; this.emit('duck', { side: b }); }
      else {
        const kind = this.pressed(b, 's') ? 'contact' : this.pressed(b, 'e') ? 'power' : null;
        if (kind) {
          const wallop = bp.boost && this.spend(b, COST.wallop);
          this.swing = { kind, t0: p.t, pass: p.t + SWING_DELAY[kind], wallop, done: false };
          this.emit('swing', { q: wallop ? 1 : 0, s: kind });
        }
      }
    }
    if (this.duck > 0) this.duck--;
    const sw = this.swing;
    if (sw && !sw.done && p.t >= sw.pass) { sw.done = true; if (this.tryContact(sw)) return; }
    if (this.bunt && !sw && p.t === p.T && this.duck <= 0) { if (this.tryBunt()) return; }
    if (p.brush && p.t === p.T - 1 && !sw && this.duck <= 0) { this.hitByPitch(); return; }
    if (p.t >= p.T + 8) this.caughtPitch();
  }

  private eff() {
    const h = this.isHuman(this.bat), d = this.o.difficulty, t = this.batT;
    const tight = this.o.mode === 'derby' ? Math.max(0.4, 1 - t.derby * 0.035) : 1;
    const w = tight * (h ? [1.5, 1.02, 0.9][d] : 1) * (0.84 + 0.03 * this.batter.con) * (t.ruckus ? 1.15 : 1) * (this.rattled ? 0.78 : 1);
    return { win: w, rad: w, mag: h ? [0.6, 0.32, 0.12][d] * tight : 0 };
  }
  timingWindow(kind: 'contact' | 'power') { return (kind === 'contact' ? 0.1 : 0.074) * this.eff().win; }

  private tryContact(sw: Swing): boolean {
    const p = this.pitch!, e = this.eff();
    const err = (sw.pass - p.T) / 60, win = this.timingWindow(sw.kind), te = err / win;
    const rad = (sw.kind === 'contact' ? 0.4 : 0.32) * e.rad;
    const ax = this.aim.x + (p.target.x - this.aim.x) * e.mag, ay = this.aim.y + (p.target.y - this.aim.y) * e.mag;
    const dx = ax - p.target.x, dy = ay - p.target.y, de = Math.hypot(dx * 0.85, dy) / rad;
    const hit = Math.abs(te) <= 1 && de <= 1 && !p.brush;
    const tq = 1 - Math.pow(Math.abs(te), 1.7), aq = 1 - 0.8 * Math.pow(Math.min(1, de), 1.8);
    const q = hit ? tq * aq : 0;
    this.feedback = { timing: err, height: dy, grade: !hit ? (Math.abs(te) > 1 ? (err < 0 ? 'WAY EARLY' : 'WAY LATE') : dy > 0 ? 'OVER IT' : 'UNDER IT') : Math.abs(te) < 0.25 ? 'DEAD ON' : err < 0 ? 'EARLY' : 'LATE', at: this.tick };
    if (!hit) { this.emit('miss', { side: this.bat }); return false; }
    const pw = sw.kind === 'power', r = this.rng, b = this.batter;
    let deg = this.hand * te * 56 + r.gauss(3 + (1 - q) * 11);
    if (q < 0.34 && r.chance(0.55)) deg = (r.chance(0.5) ? 1 : -1) * r.range(62, 110); // barely a piece of it
    const spray = deg * Math.PI / 180;
    const loft = ((pw ? (sw.wallop ? 29 : 27) : 12) - (dy / rad) * 25 + r.gauss(2 + (1 - q) * 9)) * Math.PI / 180;
    const k = Math.pow(q, 0.8);
    let ev = pw ? 19 + k * (18.5 + 1.35 * b.pow) : 21 + k * (13 + 0.8 * b.con + 0.35 * b.pow);
    if (sw.wallop) ev += 2 + 5 * q;
    if (this.batT.ruckus) ev += 2;
    if (this.o.mode === 'derby') ev += 2.5;
    this.launch(ev, spray, loft, q, false);
    this.emit('crack', { q, n: ev, s: sw.kind, x: this.ball.p.x, y: this.ball.p.y, z: this.ball.p.z, side: this.bat });
    return true;
  }

  private tryBunt(): boolean {
    const p = this.pitch!, rad = 0.46 * this.eff().rad, dx = this.aim.x - p.target.x, dy = this.aim.y - p.target.y, de = Math.hypot(dx * 0.8, dy) / rad;
    if (de > 1 || p.brush) { this.emit('miss', { side: this.bat }); this.swing = { kind: 'contact', t0: p.t, pass: p.t, wallop: false, done: true }; return false; }
    const spray = (clamp(this.pads[this.bat].x, -1, 1) * 28 + this.rng.gauss(10 + de * 10)) * Math.PI / 180;
    const loft = (-14 - (dy / rad) * 34 + this.rng.gauss(4)) * Math.PI / 180;
    this.launch(this.rng.range(9, 13), spray, loft, 0.3, true);
    this.emit('bunt', { side: this.bat });
    return true;
  }

  private launch(ev: number, spray: number, loft: number, q: number, bunt: boolean) {
    const b = this.ball; b.p = { x: this.pitch!.target.x, y: Math.max(0.35, this.pitch!.target.y), z: 0.4 };
    b.v = { x: Math.sin(spray) * Math.cos(loft) * ev, y: Math.sin(loft) * ev, z: Math.cos(spray) * Math.cos(loft) * ev };
    b.bounces = 0; b.over = null; b.rolling = false;
    this.startLive('hit');
    const l = this.live!; l.q = q; l.bunt = bunt;
    const slot = this.batT.order % 9, r = this.newRunner(this.batter, slot, 0);
    r.goal = 1; r.delay = bunt ? 8 : 16;
    this.runners.unshift(r);
    for (const q2 of this.runners) if (q2 !== r && !q2.steal) q2.goal = q2.origin;
    this.repath();
    // infield fly: two forced runners, fewer than two out, an easy pop in the infield
    const bnc = l.path[l.firstBounce];
    if (!bunt && l.fly && this.board.outs < 2 && this.bases[0] && this.bases[1] && loft > 0.7 && bnc && Math.hypot(bnc.x, bnc.z - 20) < 24 && Math.abs(bnc.x) < bnc.z - 1) l.infieldFly = true;
    if (l.infieldFly) this.emit('infieldfly');
  }

  private hitByPitch() {
    const s = this.def, t = this.teams[s];
    this.emit('hbp', { side: s, name: this.batter.name });
    t.mischief = Math.max(0, t.mischief - 35); t.warnings++; this.gain(this.bat, 30); this.racket(this.bat);
    const st = this.batT.stats[this.batT.order % 9]; st.bb++;
    const second = t.warnings % 2 === 0, out = second && !t.reliever;
    if (second && !out) t.mischief = 0; // nobody left in the bullpen, so the price is the whole meter
    this.resultText = out ? 'EJECTED' : 'BEANED';
    if (out) { t.reliever = true; t.arm = 85; this.emit('ejected', { side: s }); this.fielders[0].pl = this.pitcher; }
    this.awardFirst();
  }

  /** The bullpen call. Available between pitches. */
  changePitcher(s: Side): boolean {
    const t = this.teams[s];
    if (t.reliever || this.phase !== 'ready' || this.def !== s) return false;
    t.reliever = true; t.arm = 85; this.fielders[0].pl = this.pitcher; this.emit('reliever', { side: s, name: this.pitcher.name });
    return true;
  }

  private awardFirst() {
    const slot = this.batT.order % 9, r = this.newRunner(this.batter, slot, 0);
    const w = walkBases(this.bases, r);
    this.bases = w.bases; let n = 0;
    this.runners = [];
    this.bases.forEach((q, i) => { if (q) { q.goal = i + 1; q.steal = false; if (q.p > i + 1) q.p = i + 1; this.runners.push(q); } });
    for (const q of w.scored) { n++; this.batT.stats[q.slot].r++; }
    if (n) { applyRuns(this.board, n, false); this.batT.stats[slot].rbi += n; this.emit('score', { side: this.bat, n }); }
    this.finishPlay('batter');
  }

  private caughtPitch() {
    const p = this.pitch!, sw = this.swing, b = this.bat, d = this.def;
    this.holder = 1; this.holdT = 0;
    const inZone = Math.abs(p.target.x - ZONE.cx) <= ZONE.hw + 0.05 && Math.abs(p.target.y - ZONE.cy) <= ZONE.hh + 0.05;
    const strike = !!sw || (inZone && !p.brush);
    if (this.o.mode === 'derby') { if (sw) this.derbyMiss('WHIFF'); else { this.nextStep = 'same'; this.resultText = 'TAKEN'; this.go('result'); } return; }
    if (p.brush && !sw) { this.rattled = true; this.gain(b, -10); this.emit('rattled', { side: b, name: this.batter.name }); }
    const res = applyCall(this.board, strike ? 'strike' : 'ball');
    this.emit('call', { s: strike ? (sw ? 'swinging' : 'looking') : 'ball', n: this.board.balls * 10 + this.board.strikes });
    if (strike) this.gain(d, p.grade === 'painted' ? 5 : 2); else this.gain(b, 2);
    if (res === 'walk') {
      this.batT.stats[this.batT.order % 9].bb++; this.gain(b, 8); this.resultText = 'WALK'; this.emit('walk', { side: b, name: this.batter.name });
      this.awardFirst(); return;
    }
    if (res === 'strikeout') {
      const st = this.batT.stats[this.batT.order % 9]; st.ab++; st.k++; this.defT.ks++;
      this.gain(d, 14); this.racket(d); if (this.shot) { this.gain(b, -25); this.racket(d); }
      this.board.outs++; this.resultText = 'STRIKEOUT'; this.emit('strikeout', { side: d, name: this.batter.name, s: sw ? 'swinging' : 'looking' });
      if (this.board.outs >= 3) { this.finishPlay('batter'); return; }
    }
    this.nextStep = res === 'strikeout' ? 'batter' : 'same';
    if (this.runners.some((r) => r.steal && r.goal > r.origin)) {
      const keep = this.nextStep;
      this.startLive('steal'); this.live!.batterDone = keep === 'batter'; this.ball.p = { x: 0, y: 1, z: -1.8 }; this.holder = 1; this.sel = 1;
      return;
    }
    if (res === 'strikeout') this.finishPlay('batter'); else { this.resultText = ''; this.go('result'); this.pt = 34; }
  }

  // ---------------------------------------------------------------- live ball
  private startLive(kind: Live['kind']) {
    this.live = {
      kind, t: 0, status: kind === 'hit' ? '?' : 'fair', fly: kind === 'hit', caught: false, outs: 0, third: null, scoredAt: [], error: false, settle: 0,
      path: [], pathT: this.tick, firstBounce: -1, throwTo: -1, throwT: 0, receiver: -1, thrower: -1, infieldFly: false, robbable: false, land: null, dist: 0, forceOuts: 0,
      batterDone: kind === 'hit', endAt: 0, q: 0, bunt: false, ruleDouble: false,
    };
    this.holder = -1; this.buf = -1; this.pend = null; this.manualT = 0; this.chaser = -1;
    this.go('live'); this.covers();
  }

  speedR(r: Runner) { return 8.1 + r.pl.spd * 0.34 + (this.batT.ruckus ? 0.6 : 0); }
  speedF(f: Fielder) { return 6.7 + f.pl.spd * 0.27 + (this.defT.ruckus ? 0.6 : 0); }
  throwSpeed(f: Fielder, boost = false) { return (30 + f.pl.arm * 1.5) * (boost ? 1.35 : 1); }

  /** Recompute the look-ahead and who should chase. Call whenever the ball gets a new velocity. */
  private repath() {
    const l = this.live!;
    l.path = predict(this.ball, this.park, this.wind, this.tick); l.pathT = this.tick;
    l.firstBounce = this.ball.bounces ? -1 : l.path.findIndex((p, i) => p.y <= BALL_R + 0.35 && i > 3);
    l.land = l.firstBounce >= 0 ? l.path[l.firstBounce] : l.path[l.path.length - 1] ?? null;
    if (l.kind === 'hit' && this.ball.bounces === 0 && l.dist === 0) {
      const v = this.ball.v, g = this.park.gravity, t = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * g * this.ball.p.y))) / g;
      l.dist = Math.hypot(v.x * t + this.wind.x * t * t / 2, v.z * t + this.wind.z * t * t / 2);
    }
    const e = l.path[l.path.length - 1], w = e && l.fly && l.firstBounce < 0 ? this.wallNear(e.x, e.z) : null; l.robbable = !!w && w.d < 2 && e.y > w.h - 0.5 && e.y < w.h + 3.4;
    this.pickChaser();
  }

  /** Soonest tick (from now) at which a fielder can meet the ball. */
  intercept(f: Fielder): { i: number; x: number; z: number; y: number } {
    const l = this.live!, off = this.tick - l.pathT, sp = this.speedF(f) / 60, n = l.path.length;
    const lag = f.act === 'down' ? f.t : f.act === 'dive' ? f.t + 20 : 0;
    for (let i = Math.max(0, off); i < n; i += 2) {
      const p = l.path[i]; if (p.y > 2.3) continue;
      if (Math.hypot(p.x - f.x, p.z - f.z) - 0.8 <= sp * Math.max(0, i - off - lag)) return { i: i - off, x: p.x, z: p.z, y: p.y };
    }
    const e = l.path[n - 1] ?? this.ball.p, d = Math.hypot(e.x - f.x, e.z - f.z);
    return { i: Math.max(n - off, d / sp + lag), x: e.x, z: e.z, y: e.y };
  }

  private pickChaser() {
    let best = 1e9, who = -1;
    this.fielders.forEach((f, i) => {
      if (i === this.live!.thrower && this.live!.throwT > this.tick - 25) return;
      const t = this.intercept(f).i + (f.pos === 'P' || f.pos === 'C' ? 8 : 0);
      if (t < best) { best = t; who = i; }
    });
    this.chaser = who;
    if (this.manualT <= 0 && who >= 0) this.sel = who;
    this.covers();
  }

  private covers() {
    const right = (this.live?.land?.x ?? 0) > 0, idx = (p: Pos) => POS.indexOf(p);
    for (const f of this.fielders) f.cover = -1;
    const pref: Record<number, Pos[]> = { 1: ['1B', 'P', '2B'], 2: right ? ['SS', '2B', 'P'] : ['2B', 'SS', 'P'], 3: ['3B', 'SS', 'P'], 0: ['C', 'P', '1B'] };
    const busy = this.holder >= 0 ? this.holder : this.chaser;
    for (const b of [1, 0, 2, 3]) {
      const w = pref[b].map(idx).find((i) => i !== busy && this.fielders[i].cover < 0);
      if (w !== undefined) this.fielders[w].cover = b;
    }
  }

  private steer(f: Fielder, x: number, z: number, sp: number) {
    const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz);
    if (d < 0.15) { f.vx *= 0.5; f.vz *= 0.5; return; }
    const s = Math.min(sp, d * 10);
    f.vx += (dx / d * s - f.vx) * 0.3; f.vz += (dz / d * s - f.vz) * 0.3;
  }
  private moveF(f: Fielder) {
    let k = 1; for (const q of this.park.quirks) if (q.kind === 'mud' && Math.hypot(f.x - q.x, f.z - q.z) < q.r) k = 0.62;
    f.x += f.vx * DT * k; f.z += f.vz * DT * k;
    for (const q of this.park.quirks) {
      if (q.kind === 'belt' && Math.abs(f.x - q.x) < q.hw && Math.abs(f.z - q.z) < q.hd && this.phase === 'live') { f.x += q.vx * 0.35 * DT; f.z += q.vz * 0.35 * DT; }
      if (q.kind === 'bumper') { const d = Math.hypot(f.x - q.x, f.z - q.z), m = q.r + 0.5; if (d < m && d > 0) { f.x = q.x + (f.x - q.x) / d * m; f.z = q.z + (f.z - q.z) / d * m; } }
    }
    for (const w of this.park.walls) {
      const s = (f.x - w.ax) * w.nx + (f.z - w.az) * w.nz - 0.6; if (s >= 0 || s < -6) continue;
      const dx = w.bx - w.ax, dz = w.bz - w.az, t = ((f.x - w.ax) * dx + (f.z - w.az) * dz) / (dx * dx + dz * dz);
      if (t < -0.02 || t > 1.02) continue; f.x -= s * w.nx; f.z -= s * w.nz;
    }
    if (Math.hypot(f.vx, f.vz) > 1) f.face = Math.atan2(f.vx, f.vz);
  }
  /** Distance to the nearest wall and how tall it is there. */
  wallNear(x: number, z: number) {
    let m = 99, h = 0; for (const w of this.park.walls) { const dx = w.bx - w.ax, dz = w.bz - w.az, t = ((x - w.ax) * dx + (z - w.az) * dz) / (dx * dx + dz * dz); const d = Math.abs((x - w.ax) * w.nx + (z - w.az) * w.nz); if (t >= 0 && t <= 1 && d < m) { m = d; h = w.h; } }
    return { d: m, h };
  }

  private stepLive() {
    const l = this.live!; l.t++;
    if (this.manualT > 0) this.manualT--;
    if (l.endAt) { this.moveAll(); if (this.tick >= l.endAt) this.endPlay(); return; }

    if (this.holder < 0) {
      stepBall(this.ball, this.park, this.wind, this.tick, (e, n) => this.emit(e === 'over' ? 'overwall' : e, { x: this.ball.p.x, y: this.ball.p.y, z: this.ball.p.z, q: n }));
      if (this.ball.bounces > 0) l.fly = false;
      if (l.kind === 'hit' && this.checkFair()) return;
      if (l.throwTo >= 0 && this.tick > l.throwT + 14) { l.throwTo = -1; this.repath(); }
      else if (l.throwTo < 0 && this.tick - l.pathT >= l.path.length - 1) this.repath();
      else if (l.throwTo < 0 && l.t % 8 === 0) this.pickChaser();
    }
    this.commandDefense(); this.commandOffense();
    this.moveAll();
    if (this.holder < 0) { this.tryCatches(); if (!this.live) return; } else { this.holdT++; const f = this.fielders[this.holder]; this.ball.p = { x: f.x + Math.sin(f.face) * 0.4, y: 1.25 + f.y, z: f.z + Math.cos(f.face) * 0.4 }; }
    if (this.holder >= 0) this.checkOuts();
    this.takeouts();

    const base = this.board.outs + l.outs;
    if (base >= 3 && !l.endAt) { l.endAt = this.tick + 26; return; }
    const active = this.runners.filter((r) => r.state === 'run');
    const settled = active.every((r) => r.p === r.goal && Number.isInteger(r.p) && !r.retag && r.stun <= 0 && !(l.kind === 'hit' && !l.caught && this.forcedTo(r) > r.p));
    if (settled && this.holder >= 0 && !this.pend) { if (++l.settle > (this.isHuman(this.bat) ? 42 : 24)) this.endPlay(); } else l.settle = 0;
    if (this.o.mode !== 'game' && !(this.o.mode === 'practice' && this.o.drill !== 'bat') && l.kind === 'hit' && (l.caught || this.ball.bounces > 0) && l.t > 30) { l.endAt = this.tick + (this.o.mode === 'derby' ? 30 : 50); }
    if (l.t > 60 * 24) { this.timeouts++; this.endPlay(); }
  }

  /** Returns true when the play is over because of a foul, homer or ground-rule double. */
  private checkFair(): boolean {
    const l = this.live!, b = this.ball, fairNow = Math.abs(b.p.x) <= b.p.z + 0.12;
    if (b.over && l.throwTo < 0 && l.thrower < 0) {
      if (b.over === 'homer') { this.homer(); return true; }
      if (b.over === 'foul' && l.status !== 'fair') { this.foul(); return true; }
      if (!l.endAt) this.groundRule();
      return true;
    }
    if (b.over) { this.groundRule(); return true; } // a throw or deflection that left the field
    if (l.status === '?' && b.bounces > 0) {
      const d = Math.hypot(b.p.x, b.p.z), slow = Math.hypot(b.v.x, b.v.z) < 0.4;
      if (d > BASE_LEN || slow) { if (fairNow) l.status = 'fair'; else { this.foul(); return true; } }
    }
    return false;
  }

  private groundRule() {
    const l = this.live!; l.ruleDouble = true; this.emit('ruledouble');
    // Everyone gets two bases from where the pitch found them.
    const act = this.runners.filter((r) => r.state === 'run');
    for (const r of act) { r.retag = false; const to = Math.max(Math.min(4, r.origin + 2), Math.floor(r.p)); if (to >= 4) this.scoreRunner(r); else { r.goal = to; r.p = Math.max(r.p, to - 0.6); } }
    const seen = new Set<number>();
    for (const r of act.filter((q) => q.state === 'run').sort((a, b) => b.goal - a.goal)) { while (seen.has(r.goal) && r.goal > 1) r.goal--; seen.add(r.goal); }
    l.endAt = this.tick + 70;
  }

  private foul() {
    const l = this.live!, bunt = l.bunt;
    if (this.o.mode === 'derby') { this.derbyMiss('FOUL'); return; }
    for (const r of this.runners.slice()) { if (r.origin === 0) this.runners.splice(this.runners.indexOf(r), 1); else { r.goal = r.origin; r.steal = false; r.p = r.origin; } }
    this.live = null; this.emit('foul', { side: this.bat });
    const res = applyCall(this.board, bunt ? 'foulbunt' : 'foul');
    if (res === 'strikeout') {
      const st = this.batT.stats[this.batT.order % 9]; st.ab++; st.k++; this.defT.ks++; this.board.outs++; this.gain(this.def, 10); this.racket(this.def);
      this.resultText = 'STRIKEOUT'; this.emit('strikeout', { side: this.def, name: this.batter.name, s: 'bunting' }); this.finishPlay('batter');
    } else { this.resultText = 'FOUL'; this.nextStep = 'same'; this.go('result'); this.pt = 24; }
  }

  private homer() {
    const l = this.live!, s = this.bat, t = this.batT, ft = Math.round(l.dist * 3.95);
    t.hr++; t.longest = Math.max(t.longest, ft); this.wasHomer = true; this.derbyLast = ft;
    if (this.o.mode === 'derby') { t.derby++; this.gain(s, 10); this.racket(s, 2); this.emit('homer', { side: s, n: ft, name: this.batter.name, q: 1, x: this.ball.p.x, y: this.ball.p.y, z: this.ball.p.z }); this.go('homer'); return; }
    const act = this.runners.filter((r) => r.state === 'run'), n = act.length;
    const st = t.stats[t.order % 9]; st.ab++; st.h++; st.hr++; st.rbi += n; t.hits++;
    for (const r of act) { r.retag = false; r.goal = 4; t.stats[r.slot].r++; }
    applyRuns(this.board, n, true);
    this.gain(s, 25); this.racket(s, this.shot ? 3 : 2);
    this.resultText = n === 4 ? 'GRAND SLAM' : 'HOME RUN';
    this.emit('homer', { side: s, n: ft, name: this.batter.name, q: n, x: this.ball.p.x, y: this.ball.p.y, z: this.ball.p.z });
    this.go('homer');
  }

  private stepHomer(skip: boolean) {
    stepBall(this.ball, this.park, this.wind, this.tick);
    for (const f of this.fielders) { f.vx *= 0.9; f.vz *= 0.9; this.moveF(f); }
    for (const r of this.runners) if (r.state === 'run' && r.goal === 4) { r.p = Math.min(4, r.p + 0.0105); if (r.p >= 4) r.state = 'scored'; }
    const short = this.o.mode !== 'game';
    if (this.pt > (short ? 130 : 300) || (skip && this.pt > 45)) {
      if (this.o.mode === 'derby') { this.nextStep = 'same'; this.go('result'); this.resultText = ''; return; }
      this.runners = []; this.bases = [null, null, null]; this.finishPlay('batter');
    }
  }

  private scoreRunner(r: Runner) {
    if (r.state !== 'run') return;
    r.state = 'scored'; r.p = 4; this.live!.scoredAt.push(this.tick); this.batT.stats[r.slot].r++;
    this.emit('cross', { side: this.bat, name: r.pl.name });
  }

  /** The base this runner must reach on a force, or 0. */
  forcedTo(r: Runner): number {
    const l = this.live; if (!l || l.kind !== 'hit' || l.caught) return 0;
    for (let k = r.origin - 1; k >= 0; k--) if (!this.runners.some((q) => q.origin === k && q.state !== 'out')) return 0;
    return r.p < r.origin + 1 ? r.origin + 1 : 0;
  }

  /** Seconds until the ball could be in a glove at base b. */
  ballEta(b: number): number {
    const l = this.live!, tgt = BASES[b % 4];
    if (this.holder >= 0) {
      const f = this.fielders[this.holder], d = Math.hypot(f.x - tgt.x, f.z - tgt.z);
      return Math.min(d / this.speedF(f), 0.24 + d / this.throwSpeed(f)) + (this.pend && this.pend.base !== b % 4 ? 0.5 : 0);
    }
    if (l.throwTo >= 0) {
      const at = Math.max(0, (l.throwT - this.tick) / 60); if (l.throwTo === b % 4) return at;
      const f = BASES[l.throwTo]; return at + 0.35 + Math.hypot(f.x - tgt.x, f.z - tgt.z) / 40;
    }
    const f = this.fielders[this.chaser] ?? this.fielders[0], c = this.intercept(f);
    return c.i / 60 + 0.36 + Math.hypot(c.x - tgt.x, c.z - tgt.z) / this.throwSpeed(f);
  }
  runEta(r: Runner, to: number) { return (Math.abs(to - r.p) * BASE_LEN) / this.speedR(r) + (r.delay + r.stun) / 60; }

  private commandOffense() {
    const s = this.bat, l = this.live!, pad = this.pads[s], act = this.runners.filter((r) => r.state === 'run').sort((a, b) => b.p - a.p);
    if (this.isHuman(s)) {
      if (this.pressed(s, 'go')) for (const r of act) {
        const nx = Math.min(4, Math.floor(r.p + 1e-6) + 1); r.goal = r.goal >= nx && r.p % 1 !== 0 ? Math.min(4, nx + 1) : nx; r.auto = false; r.hold = false;
      }
      if (this.pressed(s, 'back')) for (const r of act) { r.goal = Math.floor(r.p + 1e-6); r.auto = false; r.hold = true; }
      for (const [k, b] of [['e', 1], ['n', 2], ['w', 3], ['s', 4]] as const) if (this.pressed(s, k)) {
        const r = act.find((q) => q.p > b && q.p < b + 1) ?? act.find((q) => q.p < b && q.p >= b - 1);
        if (r) { r.hold = r.p > b; r.goal = b; r.auto = false; }
      }
    }
    const boosting = pad.boost && (this.teams[s].ruckus || this.teams[s].mischief > 1);
    let moving = false;
    for (const r of act) {
      if (!r.auto && !r.hold && r.p === r.goal && l.t > 20) r.auto = true;
      if (r.auto) this.autoRun(r, act);
      if (r.retag) r.goal = r.origin;
      const f = this.forcedTo(r); if (f && !l.fly && r.goal < f) r.goal = f;
      if (l.kind === 'hit' && r.origin === 0 && r.goal < 1) r.goal = 1;
    }
    // No two runners may share a destination. A trailing forced runner pushes the one ahead.
    for (let i = act.length - 1; i > 0; i--) {
      const back = act[i], lead = act[i - 1];
      if (back.goal >= lead.goal && lead.goal < 4) { if (!l.fly && this.forcedTo(back) >= lead.goal) { if (!lead.retag) lead.goal = Math.min(4, back.goal + 1); } else if (!(l.fly && this.forcedTo(back))) back.goal = Math.max(this.forcedTo(back), Math.min(back.goal, lead.goal - 1), back.origin === 0 && l.kind === 'hit' ? 1 : 0); }
    }
    for (const r of act) { r.sprint = boosting && r.p !== r.goal; r.charge = pad.boost && r.sprint; if (r.sprint) moving = true; }
    if (moving && !this.teams[s].ruckus) this.gain(s, -COST.sprint * DT);
  }

  private autoRun(r: Runner, act: Runner[]) {
    const l = this.live!, outs = this.board.outs + l.outs, ahead = act[act.indexOf(r) - 1];
    const cpu = !this.isHuman(this.bat), need = cpu ? [0.3, 0.12, 0.05][this.o.difficulty] : 0.28;
    if (l.kind === 'steal') {
      if (r.steal && r.p < r.goal) return;
      if (r.p === r.goal) r.steal = false;
    }
    if (l.fly && outs < 2 && r.origin > 0) {
      const c = this.chaser >= 0 ? this.intercept(this.fielders[this.chaser]) : null;
      const willCatch = c && l.firstBounce >= 0 && c.i + (this.tick - l.pathT) <= l.firstBounce + 14;
      if (willCatch) { r.goal = r.origin; return; }
    }
    if (l.infieldFly && r.origin > 0) { r.goal = r.origin; return; }
    const at = Math.floor(r.p + 1e-6), on = r.p === at, next = at + 1;
    if (next > 4) return;
    const forced = this.forcedTo(r);
    if (forced && !l.fly) { r.goal = Math.max(r.goal, forced); if (next === forced && r.p < forced - 0.35) return; }
    let look = next; if (!on && next < 4 && r.p > next - 0.35) look = next + 1; // decide on the turn
    if (ahead && look >= ahead.goal && ahead.goal < 4) { if (!forced && r.goal > at && !on && look === next) r.goal = at; else if (look > next) r.goal = Math.max(r.goal, Math.min(next, r.goal)); return; }
    const m = this.ballEta(look) - this.runEta(r, look);
    if (on) { if (l.kind === 'steal' && this.holder >= 0 && m < need + 0.25) return; if (m > need) r.goal = look; else if (r.goal !== r.p) r.goal = r.p; return; }
    if (look > next) { r.goal = m > need ? look : next; return; }
    if (forced) return;
    if (m < -0.1 && this.ballEta(at) - this.runEta(r, at) > m) r.goal = at; else r.goal = next;
  }

  private moveRunner(r: Runner) {
    if (r.delay > 0) { r.delay--; return; }
    if (r.stun > 0) { r.stun--; return; }
    if (r.p === r.goal) { r.dir = 0; if (r.retag) r.retag = false; return; }
    const sp = this.speedR(r) * (r.sprint ? 1.42 : 1) * DT / BASE_LEN, dir = Math.sign(r.goal - r.p); r.dir = dir;
    let np = r.p + dir * sp;
    if ((dir > 0 && np > r.goal) || (dir < 0 && np < r.goal)) np = r.goal;
    for (const q of this.runners) if (q !== r && q.state === 'run') {
      if (dir > 0 && q.p > r.p && np > q.p - 0.07) np = Math.max(r.p, q.p - 0.07);
      if (dir < 0 && q.p < r.p && np < q.p + 0.07) np = Math.min(r.p, q.p + 0.07);
      if (dir > 0 && q.p === r.p && q.origin > r.origin) np = r.p;
    }
    r.p = np;
    if (r.retag && r.p <= r.origin) { r.p = r.origin; r.retag = false; }
    if (r.p >= 4 && this.live && !this.live.endAt) this.scoreRunner(r);
  }

  private commandDefense() {
    const s = this.def, pad = this.pads[s], l = this.live!, moving = Math.hypot(pad.x, pad.y) > 0.25;
    if (this.holder >= 0) this.sel = this.holder;
    for (const [k, b] of [['s', 0], ['e', 1], ['n', 2], ['w', 3]] as const) if (this.pressed(s, k)) { this.buf = b; this.bufT = this.tick; }
    if (this.buf >= 0 && this.tick - this.bufT > 100) this.buf = -1;
    if (this.pressed(s, 'back') && this.holder < 0) this.switchFielder();
    if (this.holder >= 0 && !this.pend && this.pressed(s, 'go')) { this.buf = this.smartBase(); this.bufT = this.tick; }
    if (this.holder >= 0) {
      if (this.buf >= 0 && !this.pend && this.holdT >= 5) {
        const h = this.fielders[this.holder], b = BASES[this.buf];
        if (h.act !== 'down' && h.act !== 'dive') {
          if (Math.hypot(h.x - b.x, h.z - b.z) > 2) { const boost = pad.boost && this.spend(s, COST.cannon); this.pend = { base: this.buf, at: this.tick + 7, boost }; h.act = 'throw'; h.t = 14; h.face = Math.atan2(b.x - h.x, b.z - h.z); }
          this.buf = -1;
        }
      }
      if (this.pend && this.tick >= this.pend.at) this.throwNow();
    }
    const f = this.fielders[this.sel];
    if (f && l.t > 12 && this.pressed(s, 'go') && f.act === 'run' && this.holder !== this.sel) this.lunge(f);
    if (f && moving && f.act === 'run') {
      this.manualT = 18; const boost = pad.boost && (this.teams[s].ruckus || this.teams[s].mischief > 1);
      if (boost && !this.teams[s].ruckus) this.gain(s, -COST.sprint * DT);
      const m = Math.max(1, Math.hypot(pad.x, pad.y)), sp = this.speedF(f) * (boost ? 1.4 : 1.06);
      f.vx += (pad.x / m * sp - f.vx) * 0.32; f.vz += (pad.y / m * sp - f.vz) * 0.32;
    }
    this.fielders.forEach((g, i) => {
      if (g.act !== 'run') return;
      if (i === this.sel && moving) return;
      const human = this.isHuman(s), lag = human ? [10, 14, 18][this.o.difficulty] : [22, 12, 7][this.o.difficulty];
      if (l.kind === 'hit' && l.t < lag) return;
      if (i === this.holder) { g.vx *= 0.7; g.vz *= 0.7; return; }
      if (this.holder < 0 && l.throwTo < 0 && (i === this.chaser || i === this.sel)) {
        const c = this.intercept(g), boost = i === this.sel && pad.boost && (this.teams[s].ruckus || this.teams[s].mischief > 1);
        if (boost && !this.teams[s].ruckus) this.gain(s, -COST.sprint * DT);
        this.steer(g, c.x, c.z, this.speedF(g) * (l.robbable ? 1.55 : boost ? 1.4 : 1)); return; // everyone finds another gear for a ball they might steal back
      }
      if (g.cover >= 0) { const b = BASES[g.cover]; this.steer(g, b.x * 0.97, b.z + (g.cover === 0 ? 0.4 : g.cover === 2 ? -0.6 : 0), this.speedF(g)); return; }
      const t = l.land ?? this.ball.p; this.steer(g, g.hx + (t.x - g.hx) * 0.45, g.hz + (t.z - g.hz) * 0.45, this.speedF(g) * 0.7);
    });
  }

  /** Where a coach would yell to throw: the most valuable out that can still be made, else ahead of the lead runner. */
  smartBase(): number {
    const f = this.fielders[this.holder], act = this.runners.filter((r) => r.state === 'run'); let best = -1, bv = -1e9;
    for (const r of act) {
      const back = r.retag && r.p > r.origin, to = back ? r.origin : this.forcedTo(r) || (r.p === r.goal ? 0 : r.goal > r.p ? Math.ceil(r.p) : Math.floor(r.p)); if (!to) continue;
      const b = BASES[to % 4], d = Math.hypot(b.x - f.x, b.z - f.z), lead = this.runEta(r, to) - (0.12 + d / this.throwSpeed(f)), v = lead > 0.04 ? 10 + to * 3 + (back || this.forcedTo(r) ? 4 : 0) : to + lead * 4;
      if (v > bv) { bv = v; best = to % 4; }
    }
    if (best >= 0) return best;
    const top = act.reduce((m, r) => Math.max(m, Math.floor(r.p + 1e-6)), 0); return top >= 3 ? 0 : top === 2 ? 3 : 2;
  }

  private switchFielder() {
    const b = this.live!.land && this.live!.fly ? this.live!.land! : this.ball.p;
    const o = this.fielders.map((f, i) => ({ i, d: Math.hypot(f.x - b.x, f.z - b.z) })).sort((p, q) => p.d - q.d);
    const at = o.findIndex((q) => q.i === this.sel); this.sel = o[(at + 1) % 3].i; this.manualT = 50;
  }

  /** Contextual hop: trip a runner, leap for a high ball, or dive for a low one. */
  private lunge(f: Fielder) {
    const bd = Math.hypot(this.ball.p.x - f.x, this.ball.p.z - f.z);
    if (bd > 5) {
      const v = this.runners.find((r) => { if (r.state !== 'run' || r.p === Math.floor(r.p)) return false; const q = basePos(r.p); return Math.hypot(q.x - f.x, q.z - f.z) < 3; });
      if (v) {
        f.act = 'down'; f.t = 34;
        if (this.spend(this.def, COST.trip)) { v.stun = 52; this.gain(this.bat, 8); this.emit('trip', { side: this.def, name: v.pl.name, x: f.x, z: f.z, y: 1 }); }
        return;
      }
    }
    const l = this.live!, off = this.tick - l.pathT; let best = 1e9, bp: V3 = this.ball.p, bi = 0;
    for (let i = off; i < Math.min(l.path.length, off + 26); i++) { const p = l.path[i], d = Math.hypot(p.x - f.x, p.z - f.z); if (d < best) { best = d; bp = p; bi = i - off; } }
    const d = Math.hypot(bp.x - f.x, bp.z - f.z) || 1;
    if (bp.y > 2.1 && d < 5) {
      const w = this.wallNear(f.x, f.z), wall = w.d < 3.2;
      f.act = 'jump'; f.t = 30; f.jumpH = wall ? Math.max(3.2, w.h + 0.8) : 1.5; const k = Math.min(6, d * 2.2); f.dx = (bp.x - f.x) / d * k; f.dz = (bp.z - f.z) / d * k; f.vx = f.dx; f.vz = f.dz;
      this.emit('leap', { side: this.def, q: wall ? 1 : 0 }); return;
    }
    const mv = Math.hypot(f.vx, f.vz), tx = d < 7 ? (bp.x - f.x) / d : mv > 1 ? f.vx / mv : Math.sin(f.face), tz = d < 7 ? (bp.z - f.z) / d : mv > 1 ? f.vz / mv : Math.cos(f.face);
    const sp = clamp(d < 7 ? d / Math.max(0.12, Math.min(0.3, bi / 60)) : 13, 9, 15);
    f.act = 'dive'; f.t = 20; f.dx = tx * sp; f.dz = tz * sp; f.face = Math.atan2(tx, tz); this.emit('dive', { side: this.def });
  }

  private moveAll() {
    for (const f of this.fielders) {
      if (f.act === 'dive') { const k = f.t / 20; f.vx = f.dx * k; f.vz = f.dz * k; const fc = f.face; this.moveF(f); f.face = fc; if (--f.t <= 0) { f.act = 'down'; f.t = 24; } continue; }
      if (f.act === 'jump') { f.y = f.jumpH * Math.sin(Math.PI * (1 - f.t / 30)); f.vx = f.dx; f.vz = f.dz; this.moveF(f); if (--f.t <= 0) { f.act = 'run'; f.y = 0; } continue; }
      if (f.act === 'down') { f.vx *= 0.8; f.vz *= 0.8; const fc = f.face; this.moveF(f); f.face = fc; if (--f.t <= 0) f.act = 'run'; continue; }
      if (f.act === 'throw') { f.vx *= 0.85; f.vz *= 0.85; const fc = f.face; this.moveF(f); f.face = fc; if (--f.t <= 0) f.act = 'run'; continue; }
      this.moveF(f);
      if (Math.hypot(f.vx, f.vz) < 1) f.face = Math.atan2(this.ball.p.x - f.x, this.ball.p.z - f.z);
    }
    for (const r of this.runners.slice().sort((a, b) => b.p - a.p)) if (r.state === 'run') this.moveRunner(r); else r.outT++;
  }

  private throwNow() {
    const pd = this.pend!, l = this.live!, f = this.fielders[this.holder]; this.pend = null;
    const b = BASES[pd.base], from = { x: f.x, y: 1.9 + f.y, z: f.z };
    const err = this.rng.chance((0.006 + (10 - f.pl.arm) * 0.0025) * (pd.boost ? 2 : 1));
    const to = { x: b.x + (err ? this.rng.range(2, 3.4) * (this.rng.chance(0.5) ? 1 : -1) : 0), y: 1.2, z: b.z + (err ? this.rng.range(-1, 2.5) : 0) };
    const tv = throwVel(from, to, this.throwSpeed(f, pd.boost), this.park.gravity);
    this.ball.p = from; this.ball.v = tv.v; this.ball.bounces = 1; this.ball.rolling = false; this.ball.over = null;
    l.thrower = this.holder; l.throwTo = pd.base; l.throwT = this.tick + Math.round(tv.t * 60); this.holder = -1; this.holdT = 0; this.buf = -1;
    this.chaser = -1; this.covers();
    l.receiver = this.fielders.findIndex((q) => q.cover === pd.base); this.sel = l.receiver; this.manualT = 0;
    l.path = predict(this.ball, this.park, this.wind, this.tick, 200); l.pathT = this.tick; if (err) { l.error = true; this.defT.errors++; this.emit('wild', { side: this.def }); }
    this.emit('throw', { side: this.def, q: pd.boost ? 1 : 0, x: from.x, y: from.y, z: from.z });
  }

  private tryCatches() {
    const l = this.live!, b = this.ball, sp = Math.hypot(b.v.x, b.v.y, b.v.z);
    if (b.over && b.p.y < 1) return;
    let best = -1, bd = 1e9;
    this.fielders.forEach((f, i) => {
      if (f.act === 'down' || f.act === 'throw') return;
      if (i === l.thrower && this.tick < l.throwT - 4 && l.throwTo >= 0) return;
      if (l.throwTo >= 0 && i !== l.receiver && this.tick < l.throwT) return;
      if (l.kind === 'hit' && l.t < 7) return;
      const r = f.act === 'dive' ? 1.75 : f.act === 'jump' ? (f.jumpH > 2 ? 2.3 : 1.7) : 1.2 + f.pl.glv * 0.02 + (this.isHuman(this.def) ? 0.22 : 0), lo = f.act === 'jump' ? f.y - 0.4 : 0, hi = (f.act === 'dive' ? 1.7 : 2.6) + f.y;
      const d = Math.hypot(b.p.x - f.x, b.p.z - f.z);
      if (d <= r && b.p.y <= hi && b.p.y >= lo && d < bd) { bd = d; best = i; }
    });
    if (best < 0) return;
    const f = this.fielders[best], hot = l.throwTo < 0 && sp > 27 ? (sp - 27) * 0.013 : 0, base = l.throwTo >= 0 ? 0.002 : 0.012;
    const pFumble = (base + hot) * (1.55 - f.pl.glv * 0.12) * (f.act === 'dive' ? 1.7 : 1) * (this.isHuman(this.def) ? 0.7 : 1);
    if (this.rng.chance(pFumble)) {
      f.act = 'down'; f.t = 26; if (sp < 30 && l.throwTo < 0) { l.error = true; this.defT.errors++; }
      const a = this.rng.range(0, Math.PI * 2), k = 3 + sp * 0.12; b.v = { x: Math.cos(a) * k, y: 5, z: Math.sin(a) * k }; if (b.bounces === 0) b.bounces = 1; l.fly = false; b.rolling = false; b.over = null;
      if (l.status === '?') { if (Math.abs(f.x) <= f.z) l.status = 'fair'; else { this.foul(); return; } }
      l.throwTo = -1; this.emit('fumble', { side: this.def, name: f.pl.name, x: f.x, y: 1, z: f.z }); this.repath(); return;
    }
    const fly = l.fly && b.bounces === 0 && l.kind === 'hit', act = f.act, rob = fly && act === 'jump' && f.jumpH > 2 && l.dist > 60;
    if (!fly && l.kind === 'hit' && l.status === '?') { if (Math.abs(b.p.x) <= b.p.z + 0.12) l.status = 'fair'; else { this.foul(); return; } }
    this.holder = best; this.holdT = 0; this.sel = best; b.v = { x: 0, y: 0, z: 0 }; b.rolling = false; const wasThrow = l.throwTo >= 0; l.throwTo = -1; l.receiver = -1; l.thrower = -1;
    if (act === 'dive') { f.act = 'down'; f.t = 16; }
    this.covers();
    if (l.kind === 'hit' && l.status === '?') l.status = 'fair'; // a caught fly plays the same either side of the line
    this.emit('catch', { side: this.def, s: fly ? 'fly' : wasThrow ? 'throw' : 'ground', q: rob ? 3 : act === 'jump' ? 2 : act === 'dive' ? 1 : 0, name: f.pl.name, x: f.x, y: 1.5 + f.y, z: f.z });
    if (fly) {
      l.fly = false; l.caught = true; const bt = this.runners.find((r) => r.origin === 0 && l.kind === 'hit');
      if (bt && bt.state === 'run') this.out(bt, false, rob ? 'ROBBED' : act === 'dive' ? 'DIVING CATCH' : 'CAUGHT');
      if (rob) { this.gain(this.def, 30); this.racket(this.def, 2); } else if (act !== 'run') { this.gain(this.def, 16); this.racket(this.def); }
      for (const r of this.runners) if (r.state === 'run' && r.p !== r.origin) { if (r.p > r.origin) { r.retag = true; r.auto = true; r.goal = r.origin; } }
    } else if (act !== 'run') this.gain(this.def, 8);
  }

  private out(r: Runner, force: boolean, how: string) {
    const l = this.live!; if (r.state !== 'run') return;
    r.state = 'out'; r.outT = 0; l.outs++; if (force) l.forceOuts++;
    this.resultText = l.outs === 2 ? 'DOUBLE PLAY' : l.outs === 3 ? 'TRIPLE PLAY' : how;
    if (this.board.outs + l.outs === 3) l.third = { force: force || (r.origin === 0 && r.p < 1 && l.kind === 'hit'), at: this.tick };
    this.gain(this.def, 7); const q = basePos(r.p);
    this.emit('out', { side: this.def, s: how, n: l.outs, name: r.pl.name, x: q.x, y: 1, z: q.z });
    if (l.outs >= 2) { this.gain(this.def, 12); this.racket(this.def, l.outs); }
  }

  private checkOuts() {
    const l = this.live!, f = this.fielders[this.holder];
    if (l.infieldFly && !l.caught && this.runners[0]?.origin === 0 && this.runners[0].state === 'run') this.out(this.runners[0], false, 'INFIELD FLY');
    const touching = (b: number) => Math.hypot(f.x - BASES[b % 4].x, f.z - BASES[b % 4].z) < 1.35 && f.y < 0.4;
    const live = () => this.runners.filter((r) => r.state === 'run').sort((a, b) => b.p - a.p);
    // Forces first: once the trailing man is out, the one ahead is safe on his bag again.
    for (const r of live()) {
      if (this.board.outs + l.outs >= 3) return;
      const force = this.forcedTo(r);
      if (force && touching(force)) { this.out(r, true, 'FORCED OUT'); this.holdT = 0; } // one out per touch, a tag needs a fresh move
      else if (r.retag && r.p > r.origin && touching(r.origin)) { this.out(r, false, 'DOUBLED OFF'); this.holdT = 0; }
    }
    for (const r of live()) {
      if (this.board.outs + l.outs >= 3) return;
      const force = this.forcedTo(r);
      const onBag = Number.isInteger(r.p) && !r.retag && !(force && r.p < force && r.origin > 0);
      if (onBag || this.holdT < 4 || f.act === 'down') continue;
      const q = basePos(r.p);
      if (r.charge && r.stun <= 0 && Math.hypot(f.x - q.x, f.z - q.z) < 2.1) { if (this.bash(r, f, true)) return; continue; }
      if (Math.hypot(f.x - q.x, f.z - q.z) < 1.3) this.out(r, false, 'TAGGED');
    }
  }

  /** Shoulder charge. Win and the ball pops loose. Lose and the runner is out on his back. */
  private bash(r: Runner, f: Fielder, hasBall: boolean): boolean {
    if (!this.spend(this.bat, COST.bash)) { r.charge = false; return false; }
    const brace = this.pads[this.def].boost && this.sel === this.fielders.indexOf(f) && this.spend(this.def, COST.cannon) ? 0.3 : 0;
    const p = clamp(0.52 + 0.06 * (r.pl.brn - f.pl.brn) + (this.batT.ruckus ? 0.15 : 0) - brace, 0.12, 0.9), win = this.rng.chance(p);
    this.emit('bash', { side: this.bat, q: win ? 1 : 0, name: win ? r.pl.name : f.pl.name, s: win ? f.pl.name : r.pl.name, x: f.x, y: 1.2, z: f.z });
    if (win) {
      const l = this.live!; f.act = 'down'; f.t = 72; const a = f.face + this.rng.range(-1, 1); f.vx = Math.sin(a) * -8; f.vz = Math.cos(a) * -8;
      this.teams[this.bat].bashes++; this.gain(this.bat, 14); this.racket(this.bat);
      if (hasBall) {
        this.ball.p = { x: f.x, y: 1.4, z: f.z }; const an = this.rng.range(0, Math.PI * 2); this.ball.v = { x: Math.cos(an) * 9, y: 7, z: Math.sin(an) * 9 }; this.ball.bounces = 1; this.ball.rolling = false; this.ball.over = null;
        this.holder = -1; this.pend = null; l.throwTo = -1; this.repath();
      }
      return hasBall;
    }
    this.gain(this.def, 12); this.racket(this.def);
    if (hasBall) this.out(r, false, 'STONEWALLED'); else { r.stun = 40; f.act = 'run'; }
    return false;
  }

  /** A charging runner can flatten a fielder who is waiting on a throw. */
  private takeouts() {
    const l = this.live!; if (l.throwTo < 0 || l.receiver < 0 || this.tick > l.throwT) return;
    const f = this.fielders[l.receiver]; if (f.act !== 'run') return;
    for (const r of this.runners) if (r.state === 'run' && r.charge && r.stun <= 0 && r.origin > 0) {
      const q = basePos(r.p); if (Math.hypot(q.x - f.x, q.z - f.z) < 1.6) { this.bash(r, f, false); r.charge = false; return; }
    }
  }

  // ---------------------------------------------------------------- wrapping up
  private endPlay() {
    const l = this.live!, b = this.board, t = this.batT, slot = t.order % 9;
    if (this.o.mode === 'derby') { this.derbyMiss(l.caught ? 'CAUGHT' : 'SHORT'); return; }
    const runs = countRuns(l.scoredAt, l.third), voided = l.scoredAt.length - runs;
    if (voided > 0) for (const r of this.runners.filter((q) => q.state === 'scored').slice(-voided)) t.stats[r.slot].r--;
    const bt = l.kind === 'hit' ? this.runners.find((r) => r.origin === 0) : null;
    b.outs = Math.min(3, b.outs + l.outs);
    if (bt) {
      const st = t.stats[slot]; st.ab++;
      const reached = bt.state === 'scored' ? 4 : bt.state === 'run' ? Math.floor(bt.p + 1e-6) : 0;
      if (l.outs === 0 && reached >= 1 && !(l.error && reached === 1)) {
        st.h++; t.hits++; this.resultText = l.ruleDouble ? 'RULE DOUBLE' : l.bunt ? 'BUNT HIT' : ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'ROUND TRIP'][reached];
        this.gain(this.bat, 8 + reached * 5); this.racket(this.bat); this.emit('hit', { side: this.bat, n: reached, name: this.batter.name });
        if (this.shot) { this.gain(this.bat, 25); this.racket(this.bat); this.emit('shotmade', { side: this.bat }); }
      } else if (l.outs === 0 && l.error) this.resultText = 'BOBBLED';
      else if (this.shot) { this.gain(this.bat, -20); this.racket(this.def); }
      if (!l.error) st.rbi += runs;
      if (!this.resultText) this.resultText = 'SAFE';
    } else if (l.kind === 'steal') {
      const got = this.runners.filter((r) => r.state !== 'out' && r.p > r.origin).length;
      if (got && !l.outs) { t.steals += got; this.gain(this.bat, 14); this.racket(this.bat); this.resultText = 'STOLEN'; this.emit('stole', { side: this.bat }); }
      else if (!l.outs) this.resultText = '';
      else { this.gain(this.def, 10); this.racket(this.def); }
    }
    this.bases = [null, null, null];
    for (const r of this.runners.filter((q) => q.state === 'run').sort((p, q) => q.p - p.p)) {
      let at = clamp(l.ruleDouble ? r.goal : Math.floor(r.p + 1e-6), 1, 3); while (at > 0 && this.bases[at - 1]) at--;
      if (at === 0) { at = [1, 2, 3].find((q) => !this.bases[q - 1]) ?? 0; }
      if (at > 0) { r.p = r.goal = at; this.bases[at - 1] = r; }
    }
    if (runs) { applyRuns(b, runs, false); this.gain(this.bat, 5 * runs); this.emit('score', { side: this.bat, n: runs }); }
    this.finishPlay(l.batterDone ? 'batter' : 'same');
  }

  private finishPlay(next: 'batter' | 'same') { this.nextStep = next; this.go('result'); }

  private afterResult() {
    const b = this.board;
    if (this.o.mode === 'derby') { this.toReady(); return; }
    if (this.nextStep === 'batter' && !b.over) this.batT.order++;
    if (this.o.mode === 'practice') { b.over = false; if (b.outs >= 3) this.bases = [null, null, null]; b.outs = 0; if (this.nextStep === 'batter') this.setBatter(); else this.toReady(); return; }
    if (b.over) { this.finish(); return; }
    if (b.outs >= 3) {
      if (this.nextStep === 'same') { /* a runner made the last out: the same batter leads off next time */ }
      this.bases = [null, null, null]; this.runners = []; this.live = null;
      endHalf(b);
      if (b.over) { this.finish(); return; }
      this.holder = 0; this.go('side'); this.emit('side', { side: this.bat }); return;
    }
    if (this.nextStep === 'batter') this.setBatter(); else this.toReady();
  }
  private finish() { this.go('final'); this.emit('final'); }

  // ---------------------------------------------------------------- home run contest
  static readonly DERBY_OUTS = 7;
  private derbyExtra = 0;
  private derbyMiss(why: string) {
    const t = this.batT; t.derbyOuts++; t.racket = 0; if (t.ruckus) { t.ruckus = false; this.emit('hush', { side: this.bat }); }
    this.resultText = why; this.emit('derbyout', { side: this.bat, s: why, n: t.derbyOuts });
    this.runners = []; this.live = null; this.nextStep = 'same';
    const cap = Match.DERBY_OUTS + this.derbyExtra;
    if (t.derbyOuts < cap) { this.go('result'); return; }
    if (this.board.half === 0) { this.board.half = 1; this.go('side'); this.emit('side', { side: 1 }); return; }
    if (this.teams[0].derby === this.teams[1].derby) { this.derbyExtra += 2; this.board.half = 0; this.go('side'); this.emit('swingoff'); return; }
    this.board.score = [this.teams[0].derby, this.teams[1].derby]; this.board.over = true; this.finish();
  }
  derbyLeft(s: Side) { return Math.max(0, Match.DERBY_OUTS + this.derbyExtra - this.teams[s].derbyOuts); }

  /** Compact fingerprint used by the determinism tests. */
  hash(): string {
    return JSON.stringify([this.tick, this.rng.state, this.board, this.ball.p, this.fielders.map((f) => [f.x, f.z]), this.runners.map((r) => r.p), this.teams.map((t) => [t.mischief, t.racket, t.order])]);
  }
}
