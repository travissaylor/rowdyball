import { describe, expect, it } from 'vitest';
import { AIM_X, BASES, Match, type MatchOpts, type Runner } from '../src/sim/match';
import { emptyPad, type Pad } from '../src/sim/types';
import { predict, type Ball } from '../src/sim/ball';
import { PARKS } from '../src/sim/parks';

const opts = (o: Partial<MatchOpts> = {}): MatchOpts => ({ seed: 7, away: 'barnacles', home: 'rivets', park: 'cannery', innings: 3, difficulty: 1, human: [false, false], ...o });
const none = (): [Pad, Pad] => [emptyPad(), emptyPad()];
/** Puts a hand-placed ball in play with chosen runners on, both sides idle humans so nothing else interferes. */
function inPlay(on: number[], outs: number, ball: Partial<Ball> & Pick<Ball, 'p' | 'v'>) {
  const m = new Match(opts({ human: [true, true] })), M = m as unknown as { newRunner(p: unknown, s: number, b: number): Runner; toReady(): void; release(g: string): void; launch(...a: number[]): void; repath(): void };
  m.bases = [1, 2, 3].map((b) => (on.includes(b) ? M.newRunner(m.teams[0].team.lineup[b + 3], b + 3, b) : null)); M.toReady(); m.board.outs = outs;
  m.pick = { id: 'heater', btn: 's', brush: false, released: 30 }; M.release('ok'); M.launch(20, 0, 0, 0.5, 0); Object.assign(m.ball, { bounces: 0, over: null, rolling: false }, ball); m.live!.infieldFly = false; m.live!.fly = (ball.bounces ?? 0) === 0; m.live!.dist = 0; M.repath();
  return m;
}
const place = (m: Match, i: number, base: number) => { Object.assign(m.fielders[i], { x: BASES[base].x, z: BASES[base].z, vx: 0, vz: 0 }); m.holder = i; m.holdT = 9; m.sel = i; m.live!.status = 'fair'; m.live!.fly = false; };

describe('live play', () => {
  it('takes the batter on a force at first and lets no run count for the third out', () => {
    const m = inPlay([3], 2, { p: { x: 0, y: 0.2, z: 10 }, v: { x: 0, y: 0, z: 0 }, bounces: 1 }); m.runners.find((r) => r.origin === 3)!.p = 3.99; m.runners.find((r) => r.origin === 3)!.goal = 4;
    m.fielders[2].x = 15; m.fielders[2].z = 12; m.holder = 2; m.holdT = 9; m.live!.status = 'fair'; m.live!.fly = false; m.step(none()); m.step(none()); expect(m.live!.scoredAt.length).toBe(1);
    place(m, 2, 1); for (let i = 0; i < 90 && m.phase !== 'side'; i++) m.step(none()); expect(m.board.score).toEqual([0, 0]); expect(m.live === null || m.board.outs === 0 || m.board.outs === 3).toBe(true);
  });
  it('drops the force on the lead runner once the batter is out', () => {
    const m = inPlay([1], 0, { p: { x: 0, y: 0.2, z: 10 }, v: { x: 0, y: 0, z: 0 }, bounces: 1 }), r = m.runners.find((q) => q.origin === 1)!; m.live!.fly = false; expect(m.forcedTo(r)).toBe(2); place(m, 2, 1); m.step(none()); expect(m.live!.outs).toBe(1); expect(m.forcedTo(r)).toBe(0);
  });
  it('makes a runner tag up, and doubles him off if the ball beats him back', () => {
    const m = inPlay([2], 0, { p: { x: 0, y: 3, z: 40 }, v: { x: 0, y: -4, z: 0 } }), r = m.runners.find((q) => q.origin === 2)!; r.p = 2.6; r.goal = 3; r.auto = false; Object.assign(m.fielders[4], { x: 0, z: 40 }); m.live!.t = 20;
    for (let i = 0; i < 40 && !m.live!.caught; i++) m.step(none()); expect(m.live!.caught).toBe(true); expect(r.retag).toBe(true); place(m, 4, 2); m.step(none()); expect(r.state).toBe('out'); expect(m.live!.outs).toBe(2);
  });
  it('lets a tagged-up runner score after the catch', () => {
    const m = inPlay([3], 0, { p: { x: 0, y: 3, z: 85 }, v: { x: 0, y: -4, z: 0 } }), r = m.runners.find((q) => q.origin === 3)!; Object.assign(m.fielders[7], { x: 0, z: 85 }); m.live!.t = 20; for (let i = 0; i < 40 && !m.live!.caught; i++) m.step(none());
    expect(r.p).toBe(3); expect(r.retag).toBe(false); const go = none(); go[0].go = true; m.step(go); for (let i = 0; i < 300 && m.board.score[0] === 0; i++) m.step(none()); expect(m.board.score[0]).toBe(1); expect(m.board.outs).toBe(1);
  });
  it('calls a grounder foul only if it is foul when it stops, is touched, or passes the bag', () => {
    const m = inPlay([], 0, { p: { x: 8, y: 0.12, z: 4 }, v: { x: 0, y: 0, z: 0 }, bounces: 1, rolling: true }); m.step(none()); expect(m.phase).toBe('result'); expect(m.board.strikes).toBe(1);
  });
  it('scores everyone on a homer and clears the bases', () => {
    const m = inPlay([1, 3], 1, { p: { x: 0, y: 20, z: 98 }, v: { x: 0, y: 5, z: 30 } }); for (let i = 0; i < 30 && m.phase === 'live'; i++) m.step(none()); expect(m.phase).toBe('homer'); expect(m.board.score[0]).toBe(3); for (let i = 0; i < 700 && m.phase !== 'ready'; i++) m.step(none()); expect(m.bases).toEqual([null, null, null]); expect(m.board.outs).toBe(1);
  });
  it('lets an outfielder climb the wall and take back a home run', () => {
    const fly = () => { const m = inPlay([], 0, { p: { x: 0, y: 8, z: 94 }, v: { x: 0, y: -6, z: 20 } }); Object.assign(m.fielders[7], { x: 0, z: 99 }); m.sel = m.chaser = 7; m.live!.t = 20; m.live!.dist = 110; return m; };
    const beaten = fly(); for (let i = 0; i < 60 && beaten.phase === 'live'; i++) beaten.step(none()); expect(beaten.phase).toBe('homer');
    const m = fly(), jump = none(); jump[1].go = true; m.step(jump); let robbed = false; for (let i = 0; i < 60; i++) { m.step(none()); if (m.events.some((e) => e.t === 'catch' && e.q === 3)) robbed = true; } expect(robbed).toBe(true); expect(m.board.score[0]).toBe(0);
  });
  it('awards two bases when a fair ball bounces out', () => {
    const m = inPlay([1], 0, { p: { x: 0, y: 6, z: 100 }, v: { x: 0, y: 4, z: 30 }, bounces: 1 }); m.live!.status = 'fair'; for (let i = 0; i < 260 && m.phase !== 'ready'; i++) m.step(none()); expect(m.board.score[0]).toBe(0); expect(m.bases.map((b) => !!b)).toEqual([false, true, true]);
  });
  it('gives the batter first and costs the pitcher when a brushback hits him', () => {
    const m = new Match(opts({ human: [true, true] })), pads = none(); for (let i = 0; i < 220 && m.phase !== 'ready'; i++) m.step(none()); for (let i = 0; i < 30; i++) m.step(none()); const before = m.teams[1].mischief; pads[1].go = true; m.step(pads); for (let i = 0; i < 200 && !m.bases[0]; i++) m.step(none()); expect(m.bases[0]).toBeTruthy(); expect(m.teams[1].mischief).toBeLessThan(before);
  });
  it('never brings an ejected starter back', () => {
    const m = new Match(opts({ human: [true, true] })), arms: string[] = [], pads = none(); pads[1].go = true;
    for (let i = 0; i < 9000 && m.teams[1].warnings < 4; i++) { const n = m.teams[1].warnings; m.step(i % 2 ? pads : none()); if (m.teams[1].warnings > n) arms.push(m.pitcher.name); }
    const [starter, relief] = [m.teams[1].team.lineup.find((p) => p.pos === 'P')!.name, m.teams[1].team.reliever.name]; expect(arms).toEqual([starter, relief, relief, relief]);
  });
});

describe('controls', () => {
  it('slides the sight, leaves it where it was let go, and never lets it leave its range', () => {
    const m = new Match(opts({ human: [true, true] })), pads = none(); while (m.phase !== 'ready') m.step(none()); pads[0].x = 1; for (let i = 0; i < 12; i++) m.step(pads); const at = m.aim.x; expect(at).toBeGreaterThan(0.05); for (let i = 0; i < 40; i++) m.step(none()); expect(m.aim.x).toBe(at); for (let i = 0; i < 200; i++) m.step(pads); expect(m.aim.x).toBeCloseTo(AIM_X);
  });
  it('makes a tap a small nudge', () => { const m = new Match(opts({ human: [true, true] })), pads = none(); while (m.phase !== 'ready') m.step(none()); pads[0].y = 1; const y = m.aim.y; for (let i = 0; i < 3; i++) m.step(pads); expect(m.aim.y - y).toBeGreaterThan(0.01); expect(m.aim.y - y).toBeLessThan(0.05); });
  it('smart-throws to the lead force, and to first when only the batter can be had', () => {
    const ball = { p: { x: 0, y: 0.2, z: 14 }, v: { x: 0, y: 0, z: 0 }, bounces: 1 }, hold = (m: Match) => { m.live!.fly = false; m.live!.status = 'fair'; m.holder = 0; m.holdT = 9; Object.assign(m.fielders[0], { x: 0, z: 14 }); };
    const a = inPlay([1], 0, ball); hold(a); a.runners.find((r) => r.origin === 1)!.goal = 2; expect(a.smartBase()).toBe(2); const b = inPlay([], 0, ball); hold(b); expect(b.smartBase()).toBe(1);
    const go = none(); go[1].go = true; b.step(go); for (let i = 0; i < 12 && b.live!.throwTo < 0; i++) b.step(none()); expect(b.live!.throwTo).toBe(1);
  });
});

describe('the engine', () => {
  it('replays exactly from the same seed and inputs', () => {
    const run = (seed: number) => { const m = new Match(opts({ seed })); for (let i = 0; i < 9000; i++) m.step(none()); return m.hash(); }; expect(run(42)).toBe(run(42)); expect(run(42)).not.toBe(run(43));
  });
  it('keeps every struck ball inside the park or over a wall', () => {
    for (const park of PARKS) for (let a = -180; a < 180; a += 9) for (const up of [0.05, 0.4, 0.9]) { const s = 48, b: Ball = { p: { x: 0, y: 1, z: 0 }, v: { x: Math.sin(a * Math.PI / 180) * Math.cos(up) * s, y: Math.sin(up) * s, z: Math.cos(a * Math.PI / 180) * Math.cos(up) * s }, spin: 0, bounces: 0, over: null, rolling: false }; const path = predict(b, park, park.wind, 0, 900), e = path[path.length - 1]; expect(Math.hypot(e.x, e.z), `${park.id} ${a}`).toBeLessThan(135); }
  });
  it('puts the player on the right side of each drill', () => {
    const drill = (d: 'bat' | 'pitch' | 'field') => new Match(opts({ mode: 'practice', drill: d, human: [d === 'bat', d !== 'bat'] }));
    expect(drill('bat').isHuman(drill('bat').bat)).toBe(true); for (const d of ['pitch', 'field'] as const) expect(drill(d).isHuman(drill(d).def)).toBe(true);
    const m = drill('field'); let balls = 0; for (let i = 0; i < 6000; i++) { m.step(none()); if (m.events.some((e) => e.t === 'crack')) balls++; } expect(balls).toBeGreaterThan(5); expect(m.timeouts).toBe(0);
  });
  it('ends a home run contest with a winner', () => {
    for (const d of [0, 1, 2] as const) { const m = new Match(opts({ seed: 5 + d, mode: 'derby', difficulty: d, innings: 1 })); for (let i = 0; i < 90000 && m.phase !== 'final'; i++) m.step(none()); expect(m.phase).toBe('final'); expect(m.teams[0].derby).not.toBe(m.teams[1].derby); expect(Math.max(m.teams[0].derby, m.teams[1].derby)).toBeLessThan(40); }
  });
});
