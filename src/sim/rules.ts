import type { Half, Side } from './types';

/** The scorebook: pure baseball bookkeeping, no physics and no randomness. */
export interface Board {
  innings: number; inning: number; half: Half;
  outs: number; balls: number; strikes: number;
  score: [number, number]; line: [number[], number[]];
  over: boolean; walkoff: boolean; mercy: number; // mercy 0 = off
}

export const newBoard = (innings: number, mercy = 0): Board => ({
  innings, inning: 1, half: 0, outs: 0, balls: 0, strikes: 0, score: [0, 0], line: [[0], []], over: false, walkoff: false, mercy,
});

export const battingSide = (b: Board): Side => b.half;

export type Call = 'ball' | 'strike' | 'foul' | 'foulbunt';
export type CountResult = 'continue' | 'walk' | 'strikeout';

export function applyCall(b: Board, call: Call): CountResult {
  if (call === 'ball') return ++b.balls >= 4 ? 'walk' : 'continue';
  if (call === 'foul') { if (b.strikes < 2) b.strikes++; return 'continue'; }
  return ++b.strikes >= 3 ? 'strikeout' : 'continue'; // a two-strike foul bunt is strike three
}

export const clearCount = (b: Board) => { b.balls = 0; b.strikes = 0; };

/** Award first to the batter. Only runners pushed from behind move. */
export function walkBases<T>(bases: (T | null)[], batter: T): { bases: (T | null)[]; scored: T[] } {
  const out = bases.slice(); const scored: T[] = [];
  let carry: T | null = batter;
  for (let i = 0; i < 3 && carry; i++) { const next: T | null = out[i]; out[i] = carry; carry = next; }
  if (carry) scored.push(carry);
  return { bases: out, scored };
}

const lastHalf = (b: Board) => b.inning >= b.innings && b.half === 1;

/** Adds runs for the batting side. A walk-off counts only the winning run, unless it was a home run. */
export function applyRuns(b: Board, runs: number, homer: boolean): number {
  const s = battingSide(b);
  if (runs > 0 && lastHalf(b) && b.score[1] + runs > b.score[0]) {
    if (!homer) runs = Math.min(runs, b.score[0] - b.score[1] + 1);
    b.walkoff = true;
  }
  b.score[s] += runs;
  b.line[s][b.inning - 1] = (b.line[s][b.inning - 1] ?? 0) + runs;
  if (b.walkoff) b.over = true;
  return runs;
}

/** Call when three are out. Moves to the next half or ends the game. */
export function endHalf(b: Board) {
  b.outs = 0; clearCount(b);
  const [a, h] = b.score;
  if (b.half === 0) {
    if (b.inning >= b.innings && h > a) { b.over = true; return; }
    if (b.mercy && b.inning >= 2 && h - a >= b.mercy) { b.over = true; return; }
    b.half = 1; b.line[1][b.inning - 1] = 0;
    return;
  }
  if (b.inning >= b.innings && a !== h) { b.over = true; return; }
  if (b.mercy && Math.abs(a - h) >= b.mercy) { b.over = true; return; }
  b.half = 0; b.inning++; b.line[0][b.inning - 1] = 0;
}

/**
 * How many runs count when a play ends with the third out.
 * No run scores if the third out was a force or the batter before first. Otherwise only runs that beat the out count.
 */
export function countRuns(scoredAt: number[], thirdOut: { force: boolean; at: number } | null): number {
  if (!thirdOut) return scoredAt.length;
  if (thirdOut.force) return 0;
  return scoredAt.filter((t) => t <= thirdOut.at).length;
}
