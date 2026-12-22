/** Plays modeled people against the computer to tune difficulty. Usage: npx vite-node tools/people.ts [games per cell] [difficulty] */
import { Match, type Pitch } from '../src/sim/match';
import { Rng } from '../src/sim/rng';
import { TEAMS } from '../src/sim/teams';
import { PARKS } from '../src/sim/parks';
import { emptyPad, type Difficulty, type Pad } from '../src/sim/types';

/** Seconds on the clock per second of play. People get more real time to react, so their noise shrinks in game time. Matches the Steady speed in src/main.ts. */
const PACE = 0.74;
/** timing noise in seconds, how often they aim, how often they chase, seconds to think before a throw */
const PEOPLE = { novice: { sig: 0.075, aim: 0.35, chase: 0.75, think: 0.7 }, average: { sig: 0.045, aim: 0.75, chase: 0.45, think: 0.4 }, good: { sig: 0.028, aim: 0.95, chase: 0.25, think: 0.22 } };
export function person(m: Match, me: 0 | 1, r: Rng, k: (typeof PEOPLE)['novice'], mem: { p: Pitch | null; at: number; ax: number; ay: number; kind: 's' | 'e'; rel: number; btn: 's' | 'e' | 'n' | 'w'; tx: number }): Pad {
  const pad = emptyPad();
  if (m.phase === 'pitch' && m.bat === me) {
    const p = m.pitch!; if (mem.p !== p) { mem.p = p; const bad = Math.abs(p.target.x) > 0.37 || Math.abs(p.target.y - 0.92) > 0.45, aims = r.chance(k.aim); mem.kind = m.o.mode === 'derby' || r.chance(0.35) ? 'e' : 's'; mem.at = bad && !r.chance(k.chase) ? 999 : p.T - (mem.kind === 'e' ? 7 : 5) + Math.round(r.gauss(k.sig * PACE) * 60 + (p.id === 'molasses' ? -k.sig * 40 : 0)); mem.ax = aims ? p.target.x + r.gauss(k.sig * 1.6) : m.aim.x; mem.ay = aims ? p.target.y + r.gauss(k.sig * 1.6) : m.aim.y; }
    const key = (v: number) => (v > 0.035 ? 1 : v < -0.035 ? -1 : 0); if (p.t > p.T * 0.4) { pad.x = key(mem.ax - m.aim.x); pad.y = key(mem.ay - m.aim.y); } if (p.t >= mem.at && p.t < mem.at + 3) { pad[mem.kind] = true; pad.boost = m.batT.mischief > 50 && mem.kind === 'e'; }
  } else if (m.def === me && (m.phase === 'ready' || m.phase === 'windup')) {
    if (m.phase === 'ready') { if (m.pt === 1) { mem.btn = (['s', 'e', 'n', 'w'] as const)[r.int(4)]; mem.rel = 34 + Math.round(r.gauss(k.sig * 1.4) * 60); mem.tx = r.range(-0.4, 0.4); } if (m.pt > 45) pad[mem.btn] = true; } else pad[mem.btn] = m.pt < mem.rel; pad.x = Math.max(-1, Math.min(1, (mem.tx - m.pitchAim.x) * 10));
  } else if (m.def === me && m.phase === 'live' && m.holder >= 0 && m.holdT > k.think * 60 * PACE && m.holdT % 20 < 2) { const f = m.runners.filter((q) => q.state === 'run' && q.goal !== q.p).sort((a, b) => a.p - b.p)[0]; if (f) pad[(['s', 'e', 'n', 'w'] as const)[f.goal % 4]] = true; }
  return pad;
}
const args = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number), n = args[0] ?? 40;
for (const d of (args.length > 1 ? [args[1]] : [0, 1, 2]) as Difficulty[]) for (const [name, k] of Object.entries(PEOPLE)) {
  let us = 0, them = 0, w = 0, h = 0, ks = 0, hr = 0, first = 0, du = 0, dt = 0; for (let s = 1; s <= n; s++) for (const mode of ['game', 'derby'] as const) {
    const r = new Rng(s * 91 + d), m = new Match({ seed: s, away: TEAMS[s % 8].id, home: TEAMS[(s * 3 + 1) % 8 === s % 8 ? (s + 1) % 8 : (s * 3 + 1) % 8].id, park: PARKS[s % 5].id, innings: 3, difficulty: d, human: [true, false], mode }), mem = { p: null, at: 0, ax: 0, ay: 0, kind: 's' as const, rel: 34, btn: 's' as const, tx: 0 }; let got = 0;
    while (m.phase !== 'final' && m.tick < 60 * 3600) { m.step([person(m, 0, r, k, mem), emptyPad()]); if (mode === 'game' && m.board.inning === 1 && m.board.half === 0 && m.teams[0].hits) got = 1; }
    if (mode === 'derby') { du += m.teams[0].derby; dt += m.teams[1].derby; continue; } us += m.board.score[0]; them += m.board.score[1]; if (m.board.score[0] > m.board.score[1]) w++; h += m.teams[0].hits; hr += m.teams[0].hr; ks += m.teams[1].ks; first += got;
  }
  const f = (v: number) => (v / n).toFixed(1); console.log(`diff ${d} ${name.padEnd(8)} runs ${f(us)}-${f(them)} wins ${Math.round((w / n) * 100)}% hits ${f(h)} HR ${f(hr)} K'd ${f(ks)} hit in 1st ${Math.round((first / n) * 100)}% | contest ${f(du)}-${f(dt)}`);
}
