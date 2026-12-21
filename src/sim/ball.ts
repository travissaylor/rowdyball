import type { Park } from './parks';
import type { V3 } from './types';

export const DT = 1 / 60;
export const BALL_R = 0.12;

export interface Ball {
  p: V3; v: V3; spin: number;
  bounces: number;
  /** Set once the ball crosses a wall. */
  over: null | 'homer' | 'bounced' | 'foul';
  rolling: boolean;
}

export type BallEvent = 'bounce' | 'wall' | 'vent' | 'bumper' | 'splat' | 'over';

export const ventOpen = (tick: number, period: number, phase: number) => (tick + phase) % period < 55;

/** Advances a free ball one tick. Shared by live play and by the look-ahead that fielders use. */
export function stepBall(b: Ball, park: Park, wind: V3, tick: number, on?: (e: BallEvent, power: number) => void) {
  if (b.over) {
    b.v.y -= park.gravity * DT;
    b.p.x += b.v.x * DT; b.p.y += b.v.y * DT; b.p.z += b.v.z * DT;
    if (b.p.y < -14) { b.p.y = -14; b.v.x = b.v.y = b.v.z = 0; }
    return;
  }
  const px = b.p.x, pz = b.p.z;
  if (!b.rolling) {
    b.v.y -= park.gravity * DT;
    if (b.bounces === 0) { b.v.x += wind.x * DT; b.v.z += wind.z * DT; }
  }
  b.p.x += b.v.x * DT; b.p.y += b.v.y * DT; b.p.z += b.v.z * DT;

  let drag = 6.5;
  for (const q of park.quirks) {
    if (q.kind === 'belt') {
      if (b.p.y < 0.5 && Math.abs(b.p.x - q.x) < q.hw && Math.abs(b.p.z - q.z) < q.hd) { b.v.x += (q.vx - b.v.x) * 0.09; b.v.z += (q.vz - b.v.z) * 0.09; drag = 0; }
      continue;
    }
    const d = Math.hypot(b.p.x - q.x, b.p.z - q.z);
    if (d > q.r) continue;
    if (q.kind === 'mud') { if (b.p.y < 0.4) { drag = 34; if (!b.rolling && b.v.y < -2) { b.v.y = 0; b.rolling = true; b.p.y = BALL_R; b.bounces++; b.v.x *= 0.45; b.v.z *= 0.45; on?.('splat', 1); } } }
    else if (q.kind === 'vent') {
      if (b.p.y < 1 && ventOpen(tick, q.period, q.phase)) {
        b.v.y = 15; b.v.x *= 0.55; b.v.z = b.v.z * 0.55 - 2; b.rolling = false; b.p.y = 1.01; if (b.bounces === 0) b.bounces = 1; on?.('vent', 1);
      }
    } else if (b.p.y < q.h && d > 0.01) {
      const nx = (b.p.x - q.x) / d, nz = (b.p.z - q.z) / d, vn = b.v.x * nx + b.v.z * nz;
      b.p.x = q.x + nx * (q.r + 0.02); b.p.z = q.z + nz * (q.r + 0.02);
      if (vn < 0) {
        const kick = Math.max(13, -vn * 0.9);
        b.v.x += (kick - vn) * nx; b.v.z += (kick - vn) * nz;
        const s = Math.hypot(b.v.x, b.v.z); if (s > 26) { b.v.x *= 26 / s; b.v.z *= 26 / s; }
        b.v.y = Math.max(b.v.y, 4); b.rolling = false; if (b.bounces === 0) b.bounces = 1; on?.('bumper', 1);
      }
    }
  }

  for (const w of park.walls) {
    const side = (b.p.x - w.ax) * w.nx + (b.p.z - w.az) * w.nz - BALL_R;
    if (side >= 0) continue;
    const prev = (px - w.ax) * w.nx + (pz - w.az) * w.nz - BALL_R;
    if (prev < -0.6) continue;
    const dx = w.bx - w.ax, dz = w.bz - w.az, l2 = dx * dx + dz * dz;
    const t = ((b.p.x - w.ax) * dx + (b.p.z - w.az) * dz) / l2;
    if (t < -0.01 || t > 1.01) continue;
    if (b.p.y > w.h) {
      const fair = w.fair && Math.abs(b.p.x) <= b.p.z + 0.3;
      b.over = fair ? (b.bounces === 0 ? 'homer' : 'bounced') : 'foul';
      b.rolling = false; on?.('over', 1);
      return;
    }
    const vn = b.v.x * w.nx + b.v.z * w.nz;
    if (vn < 0) {
      const c = w.fair ? park.bounce : 0.4;
      b.v.x -= (1 + c) * vn * w.nx; b.v.z -= (1 + c) * vn * w.nz;
      on?.('wall', -vn);
    }
    b.p.x -= side * w.nx; b.p.z -= side * w.nz;
    if (b.bounces === 0) b.bounces = 1; // off the wall is no longer catchable for an out
  }

  if (b.p.y <= BALL_R && !b.rolling) {
    b.p.y = BALL_R;
    if (b.v.y < 0) {
      const hit = -b.v.y;
      b.bounces++;
      b.v.y = hit * 0.48; b.v.x *= 0.8; b.v.z *= 0.8;
      if (b.v.y < 1.6) { b.v.y = 0; b.rolling = true; }
      on?.('bounce', hit);
    }
  }
  if (b.rolling) {
    b.p.y = BALL_R;
    const s = Math.hypot(b.v.x, b.v.z);
    if (drag > 0) { const n = Math.max(0, s - drag * DT); if (s > 0) { b.v.x *= n / s; b.v.z *= n / s; } }
  }
}

/** Future positions of a loose ball, one per tick. */
export function predict(b: Ball, park: Park, wind: V3, tick: number, n = 360): V3[] {
  const c: Ball = { p: { ...b.p }, v: { ...b.v }, spin: 0, bounces: b.bounces, over: b.over, rolling: b.rolling };
  const out: V3[] = [];
  for (let i = 0; i < n; i++) {
    stepBall(c, park, wind, tick + i + 1);
    if (c.over) break;
    out.push({ ...c.p });
    if (c.rolling && Math.abs(c.v.x) + Math.abs(c.v.z) < 0.05) break;
  }
  return out;
}

/** Launch velocity that carries a throw from a to b at a flat speed. */
export function throwVel(a: V3, b: V3, speed: number, gravity: number): { v: V3; t: number } {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), t = Math.max(0.06, d / speed);
  return { v: { x: dx / t, y: (b.y - a.y) / t + (gravity * t) / 2, z: dz / t }, t };
}
