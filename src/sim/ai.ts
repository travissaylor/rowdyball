import { AIM_X, AIM_Y, BASES, basePos, COST, RELEASE_TICK, SWING_DELAY, ZONE, type Match } from './match';
import { PITCH_INFO } from './teams';
import { emptyPad, type Pad, type Side } from './types';

/** CPU memory between ticks. */
export interface Brain {
  plan: null | { x: number; y: number; btn: 's' | 'e' | 'n' | 'w'; hold: number; brush: boolean; nasty: boolean }
    | { swing: 'contact' | 'power' | 'bunt' | null; at: number; ax: number; ay: number; wallop: boolean; duck: number };
  wait: number; leap: boolean;
}
export const newBrain = (): Brain => ({ plan: null, wait: 0, leap: false });

const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

/** The CPU looks at the match and returns a pad, exactly like a human hand would. */
export function think(m: Match, s: Side): Pad {
  const pad = emptyPad();
  if (m.phase === 'ready' || m.phase === 'windup') { if (s === m.def) pitching(m, s, pad); else waiting(m, s, pad); }
  else if (m.phase === 'pitch') { if (s === m.bat) batting(m, s, pad); }
  else if (m.phase === 'live') { if (s === m.def) fielding(m, s, pad); else running(m, s, pad); }
  return pad;
}

function pitching(m: Match, s: Side, pad: Pad) {
  const b = m.brains[s], r = m.rng, d = m.o.difficulty;
  if (m.o.mode === 'derby') return;
  if (m.phase === 'ready' && !b.plan) {
    if (m.teams[s].arm < 14 && !m.teams[s].reliever) m.changePitcher(s);
    if (!b.wait) b.wait = 26 + r.int(30);
    if (m.pt < b.wait - 14) return;
    const easy = m.o.mode === 'practice', { balls, strikes } = m.board, behind = balls >= 3 || (balls === 2 && strikes === 0), ahead = strikes === 2 && balls < 2;
    const waste = easy ? 0.1 : behind ? 0.06 : ahead ? 0.42 : 0.24;
    const out = r.chance(waste), corner = [0.55, 0.85, 1][d];
    let x = r.range(-1, 1) * ZONE.hw * corner, y = ZONE.cy + r.range(-1, 1) * ZONE.hh * corner;
    if (out) { if (r.chance(0.5)) x = (r.chance(0.5) ? 1 : -1) * (ZONE.hw + 0.14); else y = ZONE.cy + (r.chance(0.65) ? -1 : 1) * (ZONE.hh + 0.16); }
    const k = r.next(), h = 0.32 + m.pitcher.heat * 0.022, btn = k < h ? 's' : (['e', 'w', 'n'] as const)[r.int(3)];
    const mean = easy ? 0 : [0.004, 0.012, 0.02][d] * (m.bases[0] ? 0.4 : 1) * (m.teams[s].warnings % 2 ? 0.2 : 1);
    b.plan = { x, y, btn, hold: RELEASE_TICK + Math.round(r.gauss([9, 6, 3.5][d])), brush: r.chance(mean), nasty: !easy && m.teams[s].mischief > 55 && r.chance(strikes === 2 ? 0.6 : 0.22) };
    return;
  }
  const p = b.plan; if (!p || !('btn' in p)) return;
  pad.x = clamp1((p.x - m.pitchAim.x) * 14); pad.y = clamp1((p.y - m.pitchAim.y) * 14);
  if (m.phase === 'ready') { if (m.pt < b.wait) return; if (p.brush) pad.go = true; else pad[p.btn] = true; return; }
  if (!p.brush) pad[p.btn] = m.pt < p.hold;
  pad.boost = p.nasty;
}

function waiting(m: Match, s: Side, pad: Pad) {
  const b = m.brains[s]; if (m.phase !== 'ready' || m.o.mode !== 'game') return;
  if (m.pt === 20) {
    b.leap = false; const d = m.o.difficulty;
    for (const q of m.runners) if (q.p < 3 && !m.runners.some((o) => o.p === q.p + 1) && m.rng.chance((q.pl.spd - 3.5) * [0.012, 0.022, 0.028][d] * (q.p === 2 ? 0.5 : 1))) b.leap = true;
    if (m.board.strikes === 0 && m.board.balls === 0 && m.batter.pow >= 8 && m.rng.chance(0.06)) pad.n = true;
  }
  if (m.pt === 22 && b.leap) pad.go = true;
}

function batting(m: Match, s: Side, pad: Pad) {
  const b = m.brains[s], p = m.pitch!, r = m.rng, d = m.o.difficulty, pl = m.batter;
  if (!b.plan || !('swing' in b.plan)) {
    const derby = m.o.mode === 'derby', { balls, strikes } = m.board, off = Math.max(Math.abs(p.target.x) - ZONE.hw, Math.abs(p.target.y - ZONE.cy) - ZONE.hh);
    const info = PITCH_INFO[p.id], tricky = Math.abs(info.time - 1) * 0.02 + Math.hypot(p.bx, p.by) * 0.012;
    const seen = Math.min(3, m.repeat) * 0.12; // the same pitch again is easier to read
    const eye = [0.066, 0.055, 0.046][d] * (1.25 - pl.con * 0.035);
    const sigT = (eye + tricky + (p.nasty ? 0.014 : 0)) * (1 - seen) * (derby ? 0.5 : 1);
    const sigA = [0.2, 0.17, 0.14][d] * (1.2 - pl.con * 0.03) * (1 - seen) * (p.nasty ? 1.25 : 1) * (derby ? 0.7 : 1);
    let go = off <= 0.03 ? (strikes === 2 ? 0.93 : balls === 3 && strikes < 2 ? 0.5 : 0.72) : Math.max(0.03, (strikes === 2 ? 0.5 : 0.3) - off * [0.9, 1.4, 1.8][d]);
    if (derby) go = 1; if (p.brush) go = 0.02;
    let kind: 'contact' | 'power' | 'bunt' = r.chance(0.32 + (pl.pow - pl.con) * 0.06 + (balls > strikes ? 0.15 : 0) - (strikes === 2 ? 0.12 : 0)) ? 'power' : 'contact';
    if (derby) kind = 'power';
    else if (pl.pow <= 4 && pl.spd >= 7 && strikes < 2 && r.chance(0.05) && !p.brush) kind = 'bunt';
    b.plan = {
      swing: r.chance(go) ? kind : null, at: p.T + Math.round(r.gauss(sigT) * 60) - (kind === 'power' ? SWING_DELAY.power : SWING_DELAY.contact),
      ax: clamp1((p.target.x + r.gauss(sigA)) / AIM_X), ay: clamp1((p.target.y + r.gauss(sigA) - ZONE.cy - (kind === 'power' ? 0.02 : 0.01)) / AIM_Y),
      wallop: m.teams[s].mischief > (derby ? 25 : 42) && kind === 'power' && r.chance(0.7),
      duck: p.brush && r.chance([0.5, 0.7, 0.85][d]) ? p.T - 10 - r.int(8) : -1,
    };
  }
  const q = b.plan; if (!('swing' in q)) return;
  if (p.t > p.T * 0.35) { pad.x = q.ax; pad.y = q.ay; }
  if (q.duck > 0 && p.t >= q.duck) { pad.back = true; return; }
  if (q.swing === 'bunt') { pad.w = p.t > p.T * 0.3; return; }
  if (q.swing && p.t + 1 >= q.at) { pad[q.swing === 'power' ? 'e' : 's'] = true; pad.boost = q.wallop; }
}

function fielding(m: Match, s: Side, pad: Pad) {
  const l = m.live!, d = m.o.difficulty, b = m.brains[s], t = m.teams[s];
  const act = m.runners.filter((r) => r.state === 'run');
  if (m.holder < 0) {
    b.wait = 0;
    const f = m.fielders[m.sel]; if (!f || f.act !== 'run' || l.throwTo >= 0) return;
    // Would a dive or leap get there when running will not?
    const off = m.tick - l.pathT;
    for (let i = off; i < Math.min(l.path.length, off + 16); i++) {
      const p = l.path[i], dist = Math.hypot(p.x - f.x, p.z - f.z), n = i - off;
      const high = p.y > 2.6 && p.y < (m.wallDist(f.x, f.z) < 3.2 ? 5.9 : 3.8) && dist < 2 && n >= 8 && n <= 16;
      const low = p.y < 1.7 && dist > 1.6 + n * 0.16 && dist < 2 + n * 0.2 && n >= 4 && n <= 14;
      if (high || low) { if (m.rng.chance(high ? [0.12, 0.3, 0.5][d] : [0.02, 0.05, 0.1][d])) pad.go = true; break; }
    }
    const c = m.intercept(f); pad.boost = t.mischief > 35 && l.fly && c.i / 60 > 0.5 && l.firstBounce >= 0 && c.i + off > l.firstBounce;
    return;
  }
  const f = m.fielders[m.holder]; if (f.act === 'down' || m.pend) return;
  // Doubled-off chances first, then forces and tags, best base first.
  b.wait++; if (b.wait < [16, 8, 4][d] || !act.length) return;
  let best = -1, bestV = 0;
  for (const r of act) {
    const retag = r.retag && r.p > r.origin, target = retag ? r.origin : Math.max(m.forcedTo(r), r.p === r.goal ? 0 : r.goal > r.p ? Math.ceil(r.p) : Math.floor(r.p));
    if (!target || (r.p === target && !m.forcedTo(r))) continue;
    const B = BASES[target % 4], dist = Math.hypot(B.x - f.x, B.z - f.z), run = dist / m.speedF(f), thr = 0.16 + dist / m.throwSpeed(f), eta = m.runEta(r, target);
    const lead = eta - Math.min(run, thr), force = m.forcedTo(r) > 0 || retag;
    const v = lead > (force ? 0.02 : 0.1) ? 10 + target * 3 + (force ? 4 : 0) - (lead < 0.15 ? 6 : 0) : lead > -0.25 ? 1 + target : 0;
    if (v > bestV) { bestV = v; best = target % 4; }
  }
  // A runner stranded nearby: chase him down.
  for (const r of act) if (r.p % 1 !== 0) { const q = basePos(r.p), dd = Math.hypot(q.x - f.x, q.z - f.z); if (dd < 4.5) { pad.x = (q.x - f.x) / dd; pad.y = (q.z - f.z) / dd; pad.boost = t.mischief > 30; if (dd < 3 || best < 0) return; } }
  if (best >= 0 && bestV > 0.5) {
    const B = BASES[best], dist = Math.hypot(B.x - f.x, B.z - f.z);
    if (dist < 5 || dist / m.speedF(f) < 0.16 + dist / m.throwSpeed(f)) { if (dist > 0.5) { pad.x = (B.x - f.x) / dist; pad.y = (B.z - f.z) / dist; } return; }
    pad.boost = t.mischief > 45 && bestV > 9 && dist > 25; pad[(['s', 'e', 'n', 'w'] as const)[best]] = true; return;
  }
  // Nothing to get: return the ball to the infield so nobody wanders.
  if (Math.hypot(f.x, f.z - 17) > 30 && act.some((r) => r.p !== r.goal || r.goal < 4)) {
    const top = Math.max(...act.map((r) => Math.floor(r.p + 1e-6))); pad[top >= 2 ? (top >= 3 ? 's' : 'w') : 'n'] = true;
  }
}

function running(m: Match, s: Side, pad: Pad) {
  const t = m.teams[s], d = m.o.difficulty;
  for (const r of m.runners) {
    if (r.state !== 'run' || r.p === r.goal) continue;
    const to = r.goal > r.p ? Math.ceil(r.p) : Math.floor(r.p), gap = m.ballEta(to) - m.runEta(r, to);
    if (gap < 0.25 && gap > -0.5 && t.mischief > 12 && d > 0) pad.boost = true;
    if (m.holder >= 0 && t.mischief >= COST.bash) { const f = m.fielders[m.holder], q = basePos(r.p); if (Math.hypot(f.x - q.x, f.z - q.z) < 5 && !m.forcedTo(r)) pad.boost = d > 0 || m.tick % 90 < 45; }
  }
}
