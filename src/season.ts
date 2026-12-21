import { Rng } from './sim/rng';
import { TEAMS } from './sim/teams';
import type { Difficulty } from './sim/types';

/** The Barnstorm Tour: seven games, one against each rival, then the top two play for the Dented Kettle. */
export interface Season { v: 1; team: string; difficulty: Difficulty; innings: number; week: number; seed: number; rec: Record<string, { w: number; l: number; rf: number; ra: number }>; results: { opp: string; us: number; them: number }[]; stage: 'tour' | 'final' | 'done'; champion: string | null; finalOpp: string | null }

export const newSeason = (team: string, difficulty: Difficulty, innings: number, seed: number): Season => ({ v: 1, team, difficulty, innings, week: 0, seed, rec: Object.fromEntries(TEAMS.map((t) => [t.id, { w: 0, l: 0, rf: 0, ra: 0 }])), results: [], stage: 'tour', champion: null, finalOpp: null });

/** Round-robin by the circle method: week 0-6, four games each. Every pair meets once. */
export function weekGames(s: Season, week: number): [string, string][] {
  const ids = TEAMS.map((t) => t.id), me = ids.indexOf(s.team); ids.splice(me, 1); const r = new Rng(s.seed); for (let i = ids.length - 1; i > 0; i--) { const j = r.int(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const ring = ids.map((_, i) => ids[(i + week) % 7]), g: [string, string][] = [[s.team, ring[0]]]; for (let i = 1; i <= 3; i++) g.push([ring[i], ring[7 - i]]); return g;
}
export function standings(s: Season) { return TEAMS.map((t) => ({ id: t.id, ...s.rec[t.id] })).sort((a, b) => b.w - a.w || (b.rf - b.ra) - (a.rf - a.ra) || b.rf - a.rf || (a.id < b.id ? -1 : 1)); }

export interface NextGame { opp: string; home: boolean; park: string; title: string }
export function nextGame(s: Season): NextGame | null {
  if (s.stage === 'done') return null; const opp = s.stage === 'final' ? s.finalOpp! : weekGames(s, s.week)[0][1], home = s.stage === 'final' ? standings(s)[0].id === s.team : s.week % 2 === 1, host = TEAMS.find((t) => t.id === (home ? s.team : opp))!;
  return { opp, home, park: s.stage === 'final' ? 'rooftop' : host.park, title: s.stage === 'final' ? 'Final for the Dented Kettle' : `Stop ${s.week + 1} of 7` };
}
function add(s: Season, a: string, b: string, x: number, y: number) { const A = s.rec[a], B = s.rec[b]; A.rf += x; A.ra += y; B.rf += y; B.ra += x; if (x > y) { A.w++; B.l++; } else { B.w++; A.l++; } }
function paper(r: Rng, a: string, b: string, inn: number): [number, number] {
  const f = (id: string, o: string) => { const t = TEAMS.find((q) => q.id === id)!.ratings, d = TEAMS.find((q) => q.id === o)!.ratings; return (inn / 3) * Math.max(0.4, 2.2 + (t.bat + t.pow + t.run - d.field - d.pitch * 1.4) * 0.16); };
  const roll = (m: number) => { let n = 0, p = Math.exp(-m), c = p, u = r.next(); while (u > c && n < 25) { n++; p *= m / n; c += p; } return n; }; const x = roll(f(a, b)); let y = roll(f(b, a)); if (x === y) { if (r.chance(0.5)) return [x + 1, y]; y++; } return [x, y];
}
/** Record the player's result and play the rest of the week on paper. */
export function recordGame(s: Season, us: number, them: number): Season {
  const n: Season = JSON.parse(JSON.stringify(s)), g = nextGame(n)!, r = new Rng(n.seed + 1000 + n.week * 77); n.results.push({ opp: g.opp, us, them });
  if (n.stage === 'final') { n.stage = 'done'; n.champion = us > them ? n.team : g.opp; return n; }
  add(n, n.team, g.opp, us, them); for (const [a, b] of weekGames(n, n.week).slice(1)) { const [x, y] = paper(r, a, b, n.innings); add(n, a, b, x, y); }
  n.week++; if (n.week >= 7) { const st = standings(n), i = st.findIndex((t) => t.id === n.team); if (i <= 1) { n.stage = 'final'; n.finalOpp = st[1 - i].id; } else { const [x, y] = paper(r, st[0].id, st[1].id, n.innings); n.stage = 'done'; n.champion = x > y ? st[0].id : st[1].id; } }
  return n;
}
