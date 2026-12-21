/** Plays many CPU-versus-CPU games headless and prints the numbers used for tuning. Usage: npm run soak -- [games] [firstSeed] */
import type { Difficulty } from '../src/sim/types';
import { newTally, playGame } from './soak-lib';

const args = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number), n = args[0] ?? 90, from = args[1] ?? 1;
const t0 = Date.now();
for (const inn of [3, 9]) for (const d of [0, 1, 2] as Difficulty[]) {
  const t = newTally(); for (let i = 0; i < Math.ceil(n / 6); i++) playGame(from + i, t, { innings: inn, difficulty: d });
  const g = t.games, f = (v: number) => (v / g).toFixed(1);
  console.log(`${inn} inn diff ${d}: runs/team ${f(t.runs / 2)} max ${t.maxRuns} | per game H ${f(t.hits)} HR ${f(t.hr)} K ${f(t.k)} BB ${f(t.bb)} SB ${f(t.steals)} bash ${f(t.bashes)} E ${f(t.errors)} DP ${f(t.dp)} rob ${f(t.rob)} ruckus ${f(t.ruckus)} pitches ${f(t.pitches)} | min ${f(t.ticks / 3600)} extra ${t.extra}/${g} walkoff ${t.walkoffs} home ${t.homeWins} timeouts ${t.timeouts}`);
  if (d === 1) console.log('   ', JSON.stringify(Object.fromEntries(Object.entries(t.res).map(([k, v]) => [k, +(v / g).toFixed(2)]))));
  for (const b of t.bad.slice(0, 8)) console.log('  BAD', b);
  if (t.bad.length) process.exitCode = 1;
}
console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s`);
