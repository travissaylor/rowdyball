import { describe, expect, it } from 'vitest';
import { applyCall, applyRuns, countRuns, endHalf, newBoard, walkBases } from '../src/sim/rules';

describe('the count', () => {
  it('walks on ball four and strikes out on strike three', () => {
    const b = newBoard(9); expect([1, 2, 3, 4].map(() => applyCall(b, 'ball'))).toEqual(['continue', 'continue', 'continue', 'walk']);
    const c = newBoard(9); expect([1, 2, 3].map(() => applyCall(c, 'strike'))).toEqual(['continue', 'continue', 'strikeout']);
  });
  it('never strikes out on a foul, except a foul bunt', () => {
    const b = newBoard(9); for (let i = 0; i < 6; i++) expect(applyCall(b, 'foul')).toBe('continue');
    expect(b.strikes).toBe(2); expect(applyCall(b, 'foulbunt')).toBe('strikeout');
  });
});

describe('walks', () => {
  it('moves only the runners who are pushed', () => {
    expect(walkBases([null, 'b', null], 'x')).toEqual({ bases: ['x', 'b', null], scored: [] });
    expect(walkBases(['a', null, 'c'], 'x')).toEqual({ bases: ['x', 'a', 'c'], scored: [] });
    expect(walkBases(['a', 'b', 'c'], 'x')).toEqual({ bases: ['x', 'a', 'b'], scored: ['c'] });
  });
});

describe('runs on the third out', () => {
  it('wipes them out on a force and keeps the ones that beat a tag', () => {
    expect(countRuns([10, 20], { force: true, at: 30 })).toBe(0); expect(countRuns([10, 40], { force: false, at: 30 })).toBe(1); expect(countRuns([10, 40], null)).toBe(2);
  });
});

describe('ending the game', () => {
  const at = (inning: number, half: 0 | 1, a: number, h: number, mercy = 0) => { const b = newBoard(3, mercy); b.inning = inning; b.half = half; b.score = [a, h]; return b; };
  it('skips the bottom of the last when the home side already leads', () => { const b = at(3, 0, 1, 2); endHalf(b); expect(b.over).toBe(true); });
  it('plays on when tied, then ends when an extra inning settles it', () => { const b = at(3, 1, 2, 2); endHalf(b); expect([b.over, b.inning, b.half]).toEqual([false, 4, 0]); b.half = 1; b.score = [3, 2]; endHalf(b); expect(b.over).toBe(true); });
  it('caps a walk-off at the winning run, but counts all of a homer', () => {
    const b = at(3, 1, 2, 2); expect(applyRuns(b, 3, false)).toBe(1); expect([b.score[1], b.walkoff, b.over]).toEqual([3, true, true]);
    const c = at(3, 1, 2, 1); expect(applyRuns(c, 3, true)).toBe(3); expect(c.score[1]).toBe(4);
  });
  it('does not walk off early or on a tie', () => { const b = at(2, 1, 0, 0); applyRuns(b, 2, false); expect(b.over).toBe(false); const c = at(3, 1, 2, 0); applyRuns(c, 2, false); expect(c.over).toBe(false); });
  it('gives the trailing side its turn before calling mercy', () => { const b = at(1, 1, 20, 0, 15); endHalf(b); expect(b.over).toBe(true); const c = at(1, 0, 20, 0, 15); endHalf(c); expect(c.over).toBe(false); });
});
