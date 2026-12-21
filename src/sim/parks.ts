import type { V3 } from './types';

/** Fence point: angle in degrees from center (+ is right field), distance (m) and wall height (m). */
type FencePt = [deg: number, dist: number, h: number];

export type Quirk =
  | { kind: 'belt'; x: number; z: number; hw: number; hd: number; vx: number; vz: number }
  | { kind: 'vent'; x: number; z: number; r: number; period: number; phase: number }
  | { kind: 'bumper'; x: number; z: number; r: number; h: number }
  | { kind: 'mud'; x: number; z: number; r: number };

export interface Wall { ax: number; az: number; bx: number; bz: number; h: number; nx: number; nz: number; fair: boolean }

export interface Park {
  id: string; name: string; town: string; quirk: string; blurb: string;
  fence: FencePt[]; bounce: number; gravity: number; wind: V3; gusty: boolean;
  quirks: Quirk[]; walls: Wall[];
  ink: { sky: string; sky2: string; ink: string; turf: string; turf2: string; dirt: string; wall: string; trim: string; crowd: string[]; glow: string };
  mow: number;
}

const rad = Math.PI / 180;

function build(p: Omit<Park, 'walls'>): Park {
  // Fair fence plus a foul-ground loop that wraps behind the plate.
  const pts: { x: number; z: number; h: number; fair: boolean }[] = p.fence.map(([d, r, h]) => ({ x: Math.sin(d * rad) * r, z: Math.cos(d * rad) * r, h, fair: true }));
  const first = pts[0], last = pts[pts.length - 1];
  last.fair = false;
  const back: [number, number, number][] = [
    [last.x + 5, last.z - 7, 3], [36, 21, 2.4], [20, -4, 2.4], [9, -12, 5], [-9, -12, 5], [-20, -4, 2.4], [-36, 21, 2.4], [first.x - 5, first.z - 7, 3],
  ];
  for (const [x, z, h] of back) pts.push({ x, z, h, fair: false });
  const walls: Wall[] = pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    // The loop runs clockwise seen from above (left field -> right field -> behind home), so this normal points in.
    return { ax: a.x, az: a.z, bx: b.x, bz: b.z, h: a.h, nx: dz / l, nz: -dx / l, fair: a.fair };
  });
  return { ...p, walls };
}

export const PARKS: Park[] = [
  build({
    id: 'cannery', name: 'The Cannery', town: 'Port Grumble', quirk: 'Conveyor belt in left, open harbor in right',
    blurb: 'Right field is short and wet. Left field moves.',
    fence: [[-45, 88, 6], [-30, 94, 6], [-14, 100, 4], [0, 101, 3], [14, 96, 2], [29, 84, 2], [45, 76, 2]],
    bounce: 0.45, gravity: 18, wind: { x: 0.5, y: 0, z: 0 }, gusty: false,
    quirks: [{ kind: 'belt', x: -36, z: 68, hw: 15, hd: 4.5, vx: 9, vz: 0 }],
    ink: { sky: '#f3dfb4', sky2: '#eeb96a', ink: '#163c4a', turf: '#5fa98a', turf2: '#4f9a80', dirt: '#d99a5b', wall: '#c94f3a', trim: '#f6ead0', crowd: ['#c94f3a', '#f2a33a', '#1f7a78', '#f6ead0', '#163c4a'], glow: '#ff7a3c' }, mow: 0,
  }),
  build({
    id: 'crucible', name: 'The Crucible', town: 'Smeltville', quirk: 'Steam vents fire the ball skyward, walls are springy',
    blurb: 'High iron walls that ring like a bell. Watch the vents.',
    fence: [[-45, 84, 9], [-32, 88, 9], [-16, 96, 9], [0, 98, 7], [16, 96, 9], [32, 88, 9], [45, 84, 9]],
    bounce: 0.78, gravity: 18, wind: { x: 0, y: 0, z: 0 }, gusty: false,
    quirks: [
      { kind: 'vent', x: -30, z: 60, r: 3.6, period: 150, phase: 0 }, { kind: 'vent', x: 30, z: 60, r: 3.6, period: 150, phase: 75 },
      { kind: 'vent', x: 0, z: 78, r: 3.6, period: 150, phase: 40 }, { kind: 'vent', x: 0, z: 50, r: 3, period: 150, phase: 110 }],
    ink: { sky: '#f0a24a', sky2: '#d8452c', ink: '#3a1626', turf: '#a8a24a', turf2: '#989240', dirt: '#8a4a34', wall: '#54303c', trim: '#f4d9a0', crowd: ['#3a1626', '#d8452c', '#f4d9a0', '#54303c', '#f0a24a'], glow: '#ffd23c' }, mow: 1,
  }),
  build({
    id: 'shelf', name: 'Thunder Shelf', town: 'Cragtop', quirk: 'Thin air and a wind that changes every batter',
    blurb: 'A field on a ledge. The ball carries and the gusts have opinions.',
    fence: [[-45, 95, 3], [-30, 106, 3], [-15, 116, 3], [0, 122, 4], [15, 116, 3], [30, 106, 3], [45, 95, 3]],
    bounce: 0.5, gravity: 16.4, wind: { x: 0, y: 0, z: 0 }, gusty: true, quirks: [],
    ink: { sky: '#bfe0e6', sky2: '#f6e7c8', ink: '#3b2f63', turf: '#a9bf5a', turf2: '#9cb24e', dirt: '#c98f6a', wall: '#7a5a94', trim: '#fff4da', crowd: ['#5a3a74', '#e8d9a8', '#d98b3a', '#fff4da', '#3b2f63'], glow: '#b06bff' }, mow: 2,
  }),
  build({
    id: 'rooftop', name: 'The Rooftop', town: 'Neon Heights', quirk: 'Pinball bumpers in the outfield, tiny dimensions',
    blurb: 'Twelve floors up and very cozy. Bumpers kick everything.',
    fence: [[-45, 74, 3.5], [-24, 82, 3.5], [-23, 90, 3.5], [0, 92, 8], [23, 90, 3.5], [24, 82, 3.5], [45, 74, 3.5]],
    bounce: 0.55, gravity: 18, wind: { x: 0, y: 0, z: 0 }, gusty: false,
    quirks: [
      { kind: 'bumper', x: -23, z: 63, r: 2.2, h: 2.2 }, { kind: 'bumper', x: 23, z: 63, r: 2.2, h: 2.2 },
      { kind: 'bumper', x: 0, z: 72, r: 2.6, h: 2.4 }, { kind: 'bumper', x: -44, z: 53, r: 1.8, h: 2 }, { kind: 'bumper', x: 44, z: 53, r: 1.8, h: 2 }],
    ink: { sky: '#241c4e', sky2: '#7a2f7e', ink: '#140f30', turf: '#2f8f8a', turf2: '#288079', dirt: '#b45a8c', wall: '#3a2f78', trim: '#ffd9ec', crowd: ['#ff5fa2', '#8ff0d2', '#ffd9ec', '#7a5fe0', '#ffc94a'], glow: '#5ff0ff' }, mow: 3,
  }),
  build({
    id: 'bog', name: 'Kettle Bog', town: 'Swampkettle', quirk: 'Mud holes swallow grounders and boots',
    blurb: 'Deep corners, sticky puddles, something breathing in center.',
    fence: [[-45, 98, 2.4], [-28, 100, 2.4], [-10, 94, 5], [0, 90, 7], [10, 94, 5], [28, 100, 2.4], [45, 98, 2.4]],
    bounce: 0.3, gravity: 18.6, wind: { x: 0, y: 0, z: 0 }, gusty: false,
    quirks: [
      { kind: 'mud', x: -28, z: 54, r: 6 }, { kind: 'mud', x: 27, z: 60, r: 7 }, { kind: 'mud', x: 2, z: 66, r: 5.5 },
      { kind: 'mud', x: -46, z: 66, r: 5 }, { kind: 'mud', x: 12, z: 42, r: 3 }],
    ink: { sky: '#d9cfe0', sky2: '#a9c39a', ink: '#26362e', turf: '#7f9a4a', turf2: '#728d42', dirt: '#8a6a4a', wall: '#5a4632', trim: '#efe3b0', crowd: ['#6f8f2f', '#f4d35e', '#8c6fb0', '#efe3b0', '#26362e'], glow: '#c6ff4a' }, mow: 4,
  }),
];

export const parkById = (id: string): Park => PARKS.find((p) => p.id === id) ?? PARKS[0];
