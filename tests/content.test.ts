import { describe, expect, it } from 'vitest';
import { newSeason, nextGame, recordGame, standings, weekGames } from '../src/season';
import { TEAMS } from '../src/sim/teams';
import { PARKS } from '../src/sim/parks';

describe('content', () => {
  it('has complete, distinct clubs', () => {
    expect(TEAMS.length).toBe(8); const names = TEAMS.flatMap((t) => [...t.lineup, t.reliever].map((p) => p.name)); expect(new Set(names).size).toBe(names.length); expect(new Set(TEAMS.map((t) => t.c1)).size).toBe(8);
    for (const t of TEAMS) { expect(new Set(t.lineup.map((p) => p.pos)).size, t.id).toBe(9); expect(PARKS.some((p) => p.id === t.park)).toBe(true); for (const p of [...t.lineup, t.reliever]) for (const v of [p.con, p.pow, p.spd, p.glv, p.arm, p.brn, p.heat, p.junk, p.ctl]) expect(v >= 1 && v <= 10, p.name).toBe(true); }
  });
});
describe('the tour', () => {
  it('plays every rival once and every club every week', () => { const s = newSeason('rivets', 1, 3, 5), opp = new Set<string>(); for (let w = 0; w < 7; w++) { const g = weekGames(s, w); expect(new Set(g.flat()).size).toBe(8); opp.add(g[0][1]); } expect(opp.size).toBe(7); });
  it('reaches a champion whether you win or lose', () => {
    let s = newSeason('rivets', 1, 3, 5); for (let i = 0; i < 7; i++) s = recordGame(s, 5, 1); expect(s.stage).toBe('final'); expect(nextGame(s)!.opp).not.toBe('rivets'); s = recordGame(s, 2, 1); expect([s.stage, s.champion]).toEqual(['done', 'rivets']);
    let l = newSeason('rivets', 1, 3, 5); for (let i = 0; i < 7; i++) l = recordGame(l, 0, 9); expect(l.stage).toBe('done'); expect(l.champion).not.toBe('rivets'); expect(standings(l).reduce((a, t) => a + t.w - t.l, 0)).toBe(0);
  });
});
