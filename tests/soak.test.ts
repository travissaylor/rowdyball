import { describe, expect, it } from 'vitest';
import { newTally, playGame } from '../tools/soak-lib';
import type { Difficulty } from '../src/sim/types';

describe('computer against computer', () => {
  for (const d of [0, 1, 2] as Difficulty[]) it(`finishes legal games with sane scores, difficulty ${d}`, () => {
    const t = newTally(); for (let s = 500; s < 524; s++) playGame(s, t, { difficulty: d, innings: s % 4 === 0 ? 9 : 3 });
    expect(t.bad).toEqual([]); expect(t.timeouts).toBe(0); expect(t.maxRuns).toBeLessThan(40); expect(t.runs / t.games).toBeGreaterThan(1);
  });
  it('finishes home run contests', () => { const t = newTally(); for (let s = 1; s < 25; s++) { const m = playGame(s, t, { mode: 'derby', difficulty: (s % 3) as Difficulty }); expect(m.board.score[0]).not.toBe(m.board.score[1]); } expect(t.bad).toEqual([]); });
});
