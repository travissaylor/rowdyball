/** Shared by the soak script and the tests: plays a CPU-versus-CPU game headless and checks every tick. */
import { Match } from '../src/sim/match';
import { PARKS } from '../src/sim/parks';
import { TEAMS } from '../src/sim/teams';
import { emptyPad, type Difficulty } from '../src/sim/types';

export function invariant(m: Match): string | null {
  const b = m.board;
  if (b.outs < 0 || b.outs > 3) return `outs ${b.outs}`;
  if (b.balls > 4 || b.strikes > 3) return `count ${b.balls}-${b.strikes}`;
  for (const v of [m.ball.p.x, m.ball.p.y, m.ball.p.z]) if (!Number.isFinite(v)) return 'ball NaN';
  for (const f of m.fielders) if (!Number.isFinite(f.x + f.z) || Math.hypot(f.x, f.z) > 135) return `fielder lost ${f.pos}`;
  if (m.phase === 'ready') {
    const on = m.bases.filter(Boolean);
    m.bases.forEach((r, i) => { if (r && r.p !== i + 1) on.push(r); });
    if (on.length !== m.runners.length) return 'bases and runners disagree';
    if (new Set(m.runners.map((r) => r.slot)).size !== m.runners.length) return 'same player twice on base';
    if (m.runners.some((r) => r.slot === m.batT.order % 9)) return 'batter already on base';
    for (const s of [0, 1] as const) if (m.board.line[s].reduce((a, c) => a + c, 0) !== m.board.score[s]) return 'line score mismatch';
  }
  if (m.phase === 'live') {
    const act = m.runners.filter((r) => r.state === 'run').sort((a, c) => a.p - c.p);
    for (let i = 1; i < act.length; i++) {
      if (act[i].p === act[i - 1].p && !m.live!.endAt) return `two runners at ${act[i].p}`;
      if (act[i].origin < act[i - 1].origin && !m.live!.endAt) return 'runner passed another';
    }
  }
  return null;
}

export interface Tally { games: number; runs: number; hits: number; hr: number; k: number; bb: number; steals: number; cs: number; bashes: number; errors: number; ruckus: number; timeouts: number; extra: number; walkoffs: number; ticks: number; maxRuns: number; homeWins: number; dp: number; rob: number; tagup: number; bad: string[]; dist: Record<string, number>; res: Record<string, number>; pitches: number }
export const newTally = (): Tally => ({ games: 0, runs: 0, hits: 0, hr: 0, k: 0, bb: 0, steals: 0, cs: 0, bashes: 0, errors: 0, ruckus: 0, timeouts: 0, extra: 0, walkoffs: 0, ticks: 0, maxRuns: 0, homeWins: 0, dp: 0, rob: 0, tagup: 0, bad: [], dist: {}, res: {}, pitches: 0 });

export function playGame(seed: number, tally: Tally, over: Partial<{ innings: number; difficulty: Difficulty; mode: 'game' | 'derby' }> = {}) {
  const h = seed % 8, a = (seed * 3 + 1 + Math.floor(seed / 8)) % 8;
  const m = new Match({ seed, home: TEAMS[h].id, away: TEAMS[a === h ? (a + 1) % 8 : a].id, park: PARKS[Math.floor(seed / 3) % 5].id, innings: over.innings ?? [3, 6, 9][seed % 3], difficulty: over.difficulty ?? ((seed % 3) as Difficulty), human: [false, false], mode: over.mode ?? 'game' });
  const none: [ReturnType<typeof emptyPad>, ReturnType<typeof emptyPad>] = [emptyPad(), emptyPad()];
  let last = '';
  while (m.phase !== 'final' && m.tick < 60 * 60 * 90) {
    m.step(none);
    const bad = invariant(m); if (bad && bad !== last) { tally.bad.push(`seed ${seed} tick ${m.tick}: ${bad}`); last = bad; if (tally.bad.length > 40) break; }
    for (const e of m.events) { if (e.t === 'ruckus') tally.ruckus++; if (e.t === 'out' && e.n === 2) tally.dp++; if (e.t === 'catch' && e.q === 3) tally.rob++; if (e.t === 'out') { tally.res[e.s!] = (tally.res[e.s!] ?? 0) + 1; } if (e.t === 'hit') tally.res['hit' + e.n] = (tally.res['hit' + e.n] ?? 0) + 1; if (['trip', 'hbp', 'fumble', 'wild', 'infieldfly', 'ejected', 'ruledouble', 'bunt', 'foul', 'callshot', 'reliever', 'wall', 'vent', 'bumper', 'splat'].includes(e.t)) tally.res[e.t] = (tally.res[e.t] ?? 0) + 1; }
  }
  if (m.phase !== 'final') tally.bad.push(`seed ${seed} never finished (inning ${m.board.inning}, phase ${m.phase})`);
  const [x, y] = m.board.score;
  if (over.mode !== 'derby' && x === y) tally.bad.push(`seed ${seed} ended tied`);
  tally.games++; tally.runs += x + y; tally.maxRuns = Math.max(tally.maxRuns, x, y); tally.timeouts += m.timeouts; tally.ticks += m.tick; tally.pitches += m.pitches;
  if (m.board.inning > m.board.innings) tally.extra++; if (m.board.walkoff) tally.walkoffs++; if (y > x) tally.homeWins++;
  for (const t of m.teams) { tally.hits += t.hits; tally.hr += t.hr; tally.k += t.ks; tally.steals += t.steals; tally.bashes += t.bashes; tally.errors += t.errors; tally.bb += t.stats.reduce((q, r) => q + r.bb, 0); }
  return m;
}

