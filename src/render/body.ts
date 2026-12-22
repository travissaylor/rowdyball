import * as THREE from 'three';
import { at, chunk } from './print';
import { Sculpt, type Paint, type Sec } from './loft';
import type { HatKind } from '../sim/types';

/** Bone lengths and joint offsets, in body units. A standing player is about two units tall before scaling. */
export const RIG = { arm: 0.325, leg: 0.455, ankle: 0.09, hip: 0.98, hipX: 0.115, shoulderX: 0.275, shoulderY: 0.53, neck: 0.62 };
const { arm: A, leg: L } = RIG, step = (y: number, mid: number, w: number) => { const t = Math.max(0, Math.min(1, (mid + w - y) / (2 * w))); return t * t * (3 - 2 * t); };
const near = (a: number, b: number, w: number) => Math.exp(-(((a - b) / w) ** 2));
const SHOE = '#1b1a20', LEATHER = '#8c4f26', LEATHER2 = '#6d3a1a', BELT = '#1d1b22', WOOD = '#d9a05a', WOOD2 = '#b87a3a';

/** Pelvis to collar. Tints: 1 jersey, 2 trim, 3 trousers. */
export function torso(): THREE.BufferGeometry {
  const s: Sec[] = [
    { y: -0.15, rx: 0.1, rf: 0.085, rb: 0.09 }, { y: -0.09, rx: 0.175, rf: 0.115, rb: 0.135, e: 2.4 }, { y: 0, rx: 0.198, rf: 0.125, rb: 0.16, e: 2.5 }, { y: 0.075, rx: 0.186, rf: 0.128, rb: 0.135, e: 2.5 },
    { y: 0.1, rx: 0.182, rf: 0.13, rb: 0.125, e: 2.5 }, { y: 0.102, rx: 0.19, rf: 0.138, rb: 0.133, e: 2.5 }, { y: 0.138, rx: 0.188, rf: 0.138, rb: 0.132, e: 2.5 }, { y: 0.14, rx: 0.196, rf: 0.144, rb: 0.137, e: 2.5 },
    { y: 0.2, rx: 0.19, rf: 0.136, rb: 0.13, e: 2.5 }, { y: 0.3, rx: 0.212, rf: 0.142, rb: 0.145, e: 2.5 }, { y: 0.42, rx: 0.254, rf: 0.165, rb: 0.168, e: 2.6 }, { y: 0.5, rx: 0.264, rf: 0.162, rb: 0.17, e: 2.6 },
    { y: 0.56, rx: 0.236, rf: 0.132, rb: 0.156, e: 2.4 }, { y: 0.61, rx: 0.158, rf: 0.105, rb: 0.13 }, { y: 0.635, rx: 0.108, rf: 0.096, rb: 0.108 }, { y: 0.637, rx: 0.114, rf: 0.102, rb: 0.112 }, { y: 0.662, rx: 0.106, rf: 0.094, rb: 0.106 },
  ];
  return new Sculpt().loft(s, {
    seg: 28, sub: 4, weight: (y) => { const t = Math.max(0, Math.min(1, (y + 0.02) / 0.3)); return t * t * (3 - 2 * t); },
    shape: (y, a) => near(y, 0.45, 0.075) * (0.13 * near(Math.abs(a), 0.52, 0.34) - 0.05 * near(a, 0, 0.16)) + near(y, 0.47, 0.12) * (0.07 * near(Math.abs(a), 2.45, 0.3) - 0.05 * near(Math.abs(a), Math.PI, 0.2)) + near(y, -0.03, 0.07) * 0.1 * near(Math.abs(a), 2.65, 0.3),
    paint: (y, a): Paint => (y < 0.1 ? { t: 3, k: 1 } : y < 0.139 ? (Math.abs(a) < 0.24 ? { c: '#d8c27a', k: 3 } : { c: BELT, k: 2 }) : y > 0.636 ? { t: 2, k: 1 } : Math.abs(a) < 0.12 && y > 0.16 ? { t: 2, k: 1 } : { t: 1, k: 1 }),
  }).build();
}

/** Shoulder to wrist, elbow at -arm. +z is the elbow side. Tints: 1 sleeve, 2 trim, 3 skin. */
export function arm(): THREE.BufferGeometry {
  const s: Sec[] = [
    { y: 0.075, rx: 0.055, rf: 0.055 }, { y: 0.045, rx: 0.105, rf: 0.105 }, { y: -0.015, rx: 0.124, rf: 0.126 }, { y: -0.08, rx: 0.115, rf: 0.121 }, { y: -0.15, rx: 0.105, rf: 0.112 }, { y: -0.2, rx: 0.104, rf: 0.111 }, { y: -0.222, rx: 0.106, rf: 0.113 },
    { y: -0.223, rx: 0.09, rf: 0.096, rb: 0.1 }, { y: -0.26, rx: 0.083, rf: 0.084, rb: 0.09 }, { y: -0.325, rx: 0.069, rf: 0.074, rb: 0.068 }, { y: -0.39, rx: 0.081, rf: 0.076, rb: 0.08 }, { y: -0.44, rx: 0.08, rf: 0.073, rb: 0.076 }, { y: -0.53, rx: 0.06, rf: 0.056, rb: 0.055 },
    { y: -0.56, rx: 0.053, rf: 0.049 }, { y: -0.561, rx: 0.061, rf: 0.057 }, { y: -0.608, rx: 0.059, rf: 0.055 }, { y: -0.609, rx: 0.048, rf: 0.043 }, { y: -0.67, rx: 0.045, rf: 0.04 },
  ];
  return new Sculpt().loft(s, { seg: 16, sub: 3, weight: (y) => step(y, -A, 0.075), paint: (y): Paint => (y > -0.2 ? { t: 1, k: 1 } : y > -0.2225 ? { t: 2, k: 1 } : y < -0.5605 && y > -0.6085 ? { t: 2, k: 1 } : { t: 3, k: 2 }) }).build();
}

/** Hip to ankle, knee at -leg. +z is the kneecap side. Tints: 1 jersey, 2 trim, 3 trousers. */
export function leg(): THREE.BufferGeometry {
  const s: Sec[] = [
    { y: 0.08, rx: 0.09, rf: 0.09, rb: 0.1 }, { y: 0.02, rx: 0.13, rf: 0.128, rb: 0.142 }, { y: -0.08, rx: 0.138, rf: 0.142, rb: 0.146 }, { y: -0.2, rx: 0.128, rf: 0.14, rb: 0.128 }, { y: -0.33, rx: 0.108, rf: 0.118, rb: 0.104 }, { y: -0.44, rx: 0.095, rf: 0.106, rb: 0.088 },
    { y: -0.52, rx: 0.092, rf: 0.094, rb: 0.1 }, { y: -0.6, rx: 0.096, rf: 0.09, rb: 0.112 }, { y: -0.665, rx: 0.098, rf: 0.09, rb: 0.108 }, { y: -0.69, rx: 0.096, rf: 0.088, rb: 0.104 }, { y: -0.691, rx: 0.072, rf: 0.068, rb: 0.084 }, { y: -0.76, rx: 0.062, rf: 0.058, rb: 0.068 }, { y: -0.84, rx: 0.05, rf: 0.05, rb: 0.052 }, { y: -0.92, rx: 0.052, rf: 0.052 }, { y: -0.95, rx: 0.045, rf: 0.045 },
  ];
  return new Sculpt().loft(s, { seg: 18, sub: 3, weight: (y) => step(y, -L, 0.085), shape: (y, a) => near(y, -L, 0.05) * 0.07 * near(a, 0, 0.5), paint: (y, a): Paint => (y < -0.6905 ? { t: 2, k: 1 } : y < -0.668 ? { t: 2, k: 1 } : Math.abs(Math.abs(a) - Math.PI / 2) < 0.18 ? { t: 2, k: 1 } : { t: 3, k: 1 }) }).build();
}

/** Cleats, ankle at the origin, toe toward +z. */
export function foot(): THREE.BufferGeometry {
  const lie = at(0, 0, 0, Math.PI / 2), s: Sec[] = [{ y: -0.085, z: 0.03, rx: 0.035, rf: 0.04, rb: 0.03 }, { y: -0.07, z: 0.03, rx: 0.055, rf: 0.058, rb: 0.06, e: 2.6 }, { y: 0, z: 0.02, rx: 0.06, rf: 0.07, rb: 0.085, e: 2.6 }, { y: 0.09, z: 0.036, rx: 0.066, rf: 0.054, rb: 0.062, e: 2.7 }, { y: 0.17, z: 0.05, rx: 0.066, rf: 0.04, rb: 0.042, e: 2.7 }, { y: 0.215, z: 0.056, rx: 0.045, rf: 0.032, rb: 0.028 }];
  return new Sculpt().loft(s, { seg: 14, sub: 3, m: lie, paint: (_, a): Paint => (Math.abs(a) < 0.95 ? { c: '#f2eee4' } : Math.abs(Math.abs(a) - 1.7) < 0.28 ? { t: 2, k: 3 } : { c: SHOE, k: 3 }) }).build();
}

/** A closed fist at the wrist. Tint 1 is skin or batting glove. */
export function hand(): THREE.BufferGeometry {
  const g = new Sculpt().add(chunk(0.098, 0.118, 0.104, 0.62, 12), at(0, -0.055, 0), { t: 1, k: 2 }).add(chunk(0.04, 0.085, 0.045, 0.8, 8), at(0.045, -0.035, -0.045, 0.5, 0, 0.35), { t: 1, k: 2 });
  for (let i = 0; i < 4; i++) g.add(chunk(0.03, 0.046, 0.05, 0.8, 7), at(-0.036 + i * 0.024, -0.098, -0.026), { t: 1, k: 2 }); return g.build();
}

/** Fielder's mitt: four fat fingers, a thumb and a laced web, pocket toward -z. */
export function mitt(): THREE.BufferGeometry {
  const g = new Sculpt().add(chunk(0.21, 0.2, 0.09, 0.72, 14), at(0, -0.1, 0.012), { c: LEATHER, k: 2 }).add(chunk(0.17, 0.06, 0.11, 0.8, 10), at(0, -0.01, 0), { t: 2, k: 2 });
  for (let i = 0; i < 4; i++) g.add(chunk(0.058, 0.18, 0.066, 0.78, 9), at(-0.088 + i * 0.05, -0.215 + Math.abs(i - 1.3) * 0.012, 0.006, 0.14, 0, -0.2 + i * 0.11), { c: i % 2 ? LEATHER : '#96572c', k: 2 });
  return g.add(chunk(0.06, 0.17, 0.066, 0.8, 9), at(0.128, -0.135, -0.004, 0.1, 0, 0.62), { c: LEATHER, k: 2 }).add(chunk(0.075, 0.12, 0.03, 0.6, 9), at(0.098, -0.205, 0.008, 0.1, 0, 0.3), { c: LEATHER2, k: 2 }).build();
}

/** Neck, skull and face. Origin at the base of the neck. Tints: 1 skin, 2 hair. */
export function head(): THREE.BufferGeometry {
  const skin: Paint = { t: 1, k: 2 }, hair: Paint = { t: 2 }, g = new Sculpt();
  g.loft([{ y: -0.05, z: -0.012, rx: 0.115, rf: 0.085, rb: 0.1 }, { y: 0.02, z: -0.006, rx: 0.088, rf: 0.078, rb: 0.09 }, { y: 0.09, rx: 0.082, rf: 0.074, rb: 0.086 }, { y: 0.16, rx: 0.08, rf: 0.07, rb: 0.084 }], { seg: 14, sub: 2, paint: skin });
  g.loft([
    { y: 0.09, z: 0.045, rx: 0.038, rf: 0.05, rb: 0.03 }, { y: 0.105, z: 0.035, rx: 0.066, rf: 0.076, rb: 0.05, e: 2.5 }, { y: 0.135, z: 0.02, rx: 0.09, rf: 0.092, rb: 0.075, e: 2.6 }, { y: 0.175, z: 0.01, rx: 0.103, rf: 0.102, rb: 0.105, e: 2.4 }, { y: 0.225, z: 0.002, rx: 0.109, rf: 0.107, rb: 0.124, e: 2.3 },
    { y: 0.262, rx: 0.108, rf: 0.103, rb: 0.13, e: 2.3 }, { y: 0.3, rx: 0.111, rf: 0.112, rb: 0.132, e: 2.3 }, { y: 0.35, rx: 0.104, rf: 0.104, rb: 0.124 }, { y: 0.392, rx: 0.08, rf: 0.078, rb: 0.096 }, { y: 0.415, rx: 0.04, rf: 0.04, rb: 0.05 },
  ], { seg: 22, sub: 3, paint: (y, a) => (Math.abs(a) > 1.95 && y > 0.17 ? hair : Math.abs(a) > 1.5 && Math.abs(a) < 1.95 && y > 0.22 ? hair : skin), shape: (y, a) => 0.07 * near(y, 0.205, 0.022) * near(Math.abs(a), 0.95, 0.25) - 0.09 * near(y, 0.255, 0.018) * near(Math.abs(a), 0.42, 0.2) });
  g.add(chunk(0.042, 0.075, 0.05, 0.85, 9), at(0, 0.212, 0.115, -0.22), skin).add(chunk(0.058, 0.032, 0.04, 0.85, 9), at(0, 0.186, 0.118), skin).add(chunk(0.066, 0.013, 0.02, 0.7, 8), at(0, 0.15, 0.108), { c: '#6d3530' }).add(chunk(0.052, 0.016, 0.02, 0.8, 8), at(0, 0.139, 0.108), { t: 1, k: 2, c: '#e2b0a4' });
  for (const s of [1, -1]) g.add(chunk(0.04, 0.02, 0.022, 0.9, 9), at(0.043 * s, 0.251, 0.094), { c: '#f4efe6', k: 3 }).add(chunk(0.017, 0.019, 0.012, 1, 8), at(0.041 * s, 0.25, 0.1045), { c: '#1c1512', k: 3 }).add(chunk(0.056, 0.014, 0.03, 0.8, 8), at(0.044 * s, 0.262, 0.096, 0, 0, -0.16 * s), skin)
    .add(chunk(0.062, 0.017, 0.026, 0.7, 8), at(0.046 * s, 0.28, 0.1, 0, -0.3 * s, -0.24 * s), hair).add(chunk(0.024, 0.066, 0.044, 0.85, 9), at(0.112 * s, 0.232, -0.012, 0, 0.35 * s), skin).add(chunk(0.052, 0.012, 0.01, 0.6, 8), at(0.05 * s, 0.226, 0.1, 0, 0.42 * s), { c: '#2a2026' });
  return g.build();
}

/** Beard shell over the jaw. Tint 1 is hair. */
export function beard(): THREE.BufferGeometry {
  return new Sculpt().loft([{ y: 0.075, z: 0.045, rx: 0.045, rf: 0.056, rb: 0.03 }, { y: 0.1, z: 0.035, rx: 0.077, rf: 0.09, rb: 0.05, e: 2.5 }, { y: 0.135, z: 0.02, rx: 0.099, rf: 0.103, rb: 0.075, e: 2.6 }, { y: 0.172, z: 0.01, rx: 0.111, rf: 0.107, rb: 0.105, e: 2.4 }, { y: 0.235, z: 0, rx: 0.114, rf: 0.09, rb: 0.105 }], { seg: 16, sub: 2, arc: [-1.72, 1.72], paint: { t: 1 }, shape: (y, a) => (y > 0.143 && Math.abs(a) < 0.72 ? -0.2 : 0) }).add(chunk(0.1, 0.022, 0.03, 0.7, 9), at(0, 0.167, 0.108), { t: 1 }).build();
}

/** The catcher's mask, worn over any hat turned out of the way. Tints: 1 shell, 2 trim. */
export function mask(): THREE.BufferGeometry {
  const g = new Sculpt().loft([{ y: 0.17, rx: 0.13, rf: 0.1, rb: 0.146 }, { y: 0.24, rx: 0.135, rf: 0.122, rb: 0.155 }, { y: 0.32, rx: 0.136, rf: 0.136, rb: 0.156 }, { y: 0.39, rx: 0.112, rf: 0.112, rb: 0.13 }, { y: 0.435, rx: 0.05, rf: 0.05, rb: 0.06 }], { seg: 20, sub: 3, paint: (y, a) => (Math.abs(a) < 0.18 && y > 0.3 ? { t: 2, k: 3 } : { t: 1, k: 3 }), shape: (y, a) => (Math.abs(a) < 1.15 && y < 0.3 ? -0.3 : 0) });
  for (let i = 0; i < 4; i++) g.add(new THREE.TorusGeometry(0.118, 0.0085, 5, 14, Math.PI * 0.86), at(0, 0.115 + i * 0.05, 0.035, Math.PI / 2, 0, Math.PI * 0.07), { c: '#c9cbd2', k: 3 }); for (const x of [-0.045, 0.045]) g.add(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 5), at(x, 0.2, 0.145), { c: '#c9cbd2', k: 3 }); return g.build();
}
/** Chest protector, skinned with the torso. Tints: 1 pad, 2 trim. */
export function vest(): THREE.BufferGeometry {
  return new Sculpt().loft([{ y: 0.1, rx: 0.2, rf: 0.17, e: 2.6 }, { y: 0.2, rx: 0.21, rf: 0.176, e: 2.6 }, { y: 0.32, rx: 0.236, rf: 0.188, e: 2.7 }, { y: 0.44, rx: 0.276, rf: 0.212, e: 2.7 }, { y: 0.54, rx: 0.262, rf: 0.19, e: 2.6 }, { y: 0.61, rx: 0.17, rf: 0.135 }], { seg: 18, sub: 4, arc: [-1.62, 1.62], weight: (y) => Math.max(0, Math.min(1, (y + 0.02) / 0.3)), paint: (y, a) => (Math.abs(a) > 1.4 || Math.abs(((y * 11) % 1) - 0.5) > 0.42 ? { t: 2, k: 2 } : { t: 1, k: 2 }) }).loft([{ y: 0.14, rx: 0.202, rf: 0.14, rb: 0.146, e: 2.5 }, { y: 0.17, rx: 0.202, rf: 0.14, rb: 0.146, e: 2.5 }], { seg: 20, sub: 1, weight: () => 0.5, paint: { t: 2 } }).build();
}
/** Shin guards, skinned with the leg. */
export function guard(): THREE.BufferGeometry {
  return new Sculpt().loft([{ y: -0.36, rx: 0.115, rf: 0.128 }, { y: -0.45, rx: 0.118, rf: 0.14 }, { y: -0.54, rx: 0.108, rf: 0.118 }, { y: -0.7, rx: 0.098, rf: 0.106 }, { y: -0.86, rx: 0.075, rf: 0.084 }], { seg: 12, sub: 3, arc: [-1.5, 1.5], weight: (y) => step(y, -L, 0.085), paint: (y, a) => (Math.abs(a) > 1.2 || Math.abs(y + 0.56) < 0.018 ? { t: 2, k: 3 } : { t: 1, k: 3 }) }).build();
}

/** Curved patches that carry the back number (tint 0) and the club letter on the chest (tint 1). */
export function digits(): THREE.BufferGeometry {
  const back: Sec[] = [], front: Sec[] = []; for (let i = 0; i <= 6; i++) { const y = 0.27 + i * 0.043, t = i / 6; back.push({ y, rx: 0.222 + t * 0.046, rf: 0.17, rb: 0.158 + Math.sin(t * 2.2) * 0.026, e: 2.5 }); } for (let i = 0; i <= 4; i++) { const y = 0.385 + i * 0.032; front.push({ y, rx: 0.262, rf: 0.187 - Math.abs(i - 2) * 0.003, rb: 0.17, e: 2.6 }); }
  return new Sculpt().loft(back, { seg: 12, sub: 1, arc: [Math.PI - 0.86, Math.PI + 0.86], paint: {}, shape: (y, a) => near(y, 0.47, 0.12) * 0.06 * near(Math.abs(a), 2.45, 0.3) }).loft(front, { seg: 6, sub: 1, arc: [0.18, 0.78], paint: { t: 1 }, shape: (y, a) => near(y, 0.45, 0.075) * 0.1 * near(Math.abs(a), 0.52, 0.34) }).build();
}
/** Four rows of five: ten numerals, then one letter per club. Red channel is the fill, alpha the outline. */
export function digitAtlas(letters: string[]): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 640; c.height = 512; const x = c.getContext('2d')!; x.font = '118px "Rowdy Block"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  [...'0123456789', ...letters].forEach((ch, i) => { const px = (i % 5) * 128 + 64, py = Math.floor(i / 5) * 128 + 68; x.lineWidth = 16; x.strokeStyle = '#000'; x.strokeText(ch, px, py, 100); x.fillStyle = '#f00'; x.fillText(ch, px, py, 100); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

export function bat(): THREE.BufferGeometry {
  const s: Sec[] = [{ y: -0.12, rx: 0.02, rf: 0.02 }, { y: -0.115, rx: 0.036, rf: 0.036 }, { y: -0.095, rx: 0.034, rf: 0.034 }, { y: -0.08, rx: 0.021, rf: 0.021 }, { y: 0.2, rx: 0.022, rf: 0.022 }, { y: 0.45, rx: 0.036, rf: 0.036 }, { y: 0.66, rx: 0.05, rf: 0.05 }, { y: 0.86, rx: 0.052, rf: 0.052 }, { y: 0.9, rx: 0.04, rf: 0.04 }];
  return new Sculpt().loft(s, { seg: 12, sub: 3, paint: (y) => (y > -0.08 && y < 0.2 ? { c: '#2a2429', k: 2 } : y > 0.5 && y < 0.53 ? { t: 2, k: 3 } : y < -0.08 ? { c: WOOD2, k: 3 } : { c: WOOD, k: 3 }) }).build();
}

/** Club headgear, fitted to the skull. Tints: 1 club color, 2 trim. Every club bats in its own hat with an ear guard bolted on. */
export function hats(): Record<HatKind, THREE.BufferGeometry> {
  const M: Paint = { t: 1, k: 1 }, T: Paint = { t: 2, k: 1 }, G: Paint = { t: 1, k: 3 }, GT: Paint = { t: 2, k: 3 };
  const crown = (p: Paint, tall = 0, band: Paint | null = null) => new Sculpt().loft([{ y: 0.272, z: -0.006, rx: 0.119, rf: 0.121, rb: 0.137 }, { y: 0.3, z: -0.006, rx: 0.121, rf: 0.124, rb: 0.139 }, { y: 0.36, z: -0.008, rx: 0.117, rf: 0.122, rb: 0.132 }, { y: 0.408 + tall, z: -0.012, rx: 0.093, rf: 0.098, rb: 0.104 }, { y: 0.436 + tall, z: -0.014, rx: 0.045, rf: 0.05, rb: 0.05 }], { seg: 20, sub: 3, paint: (y) => (band && y < 0.302 ? band : p) });
  const peak = (g: Sculpt, p: Paint, len = 0.13, drop = 0.16) => g.add(chunk(0.2, 0.016, len * 1.5, 0.72, 16), at(0, 0.283, 0.12 + len * 0.35, drop), p);
  const horn = (g: Sculpt, s: number) => { for (let i = 0; i < 9; i++) { const u = i / 8, a = -0.5 + u * 4.2, r = 0.085 - u * 0.03; g.add(new THREE.SphereGeometry(0.036 * (1 - u * 0.72), 9, 7), at((0.135 + u * 0.05) * s, 0.31 + Math.cos(a) * r, -0.035 - Math.sin(a) * r), { c: i % 2 ? '#d9c79c' : '#efe1bd', k: 2 }); } };
  const sailor = peak(crown(T, 0, M).add(chunk(0.32, 0.075, 0.33, 0.62, 18), at(0, 0.415, -0.012, -0.06), T).add(chunk(0.045, 0.045, 0.02, 0.8, 9), at(0, 0.35, 0.122, -0.2), { c: '#e0b84a', k: 3 }), { c: '#17181f', k: 3 }, 0.1, 0.3);
  const goggles = peak(crown(M, 0, T), T); for (const s of [1, -1]) goggles.add(new THREE.CylinderGeometry(0.042, 0.046, 0.034, 14), at(0.046 * s, 0.352, 0.122, Math.PI / 2 - 0.25), { c: '#b98a3c', k: 3 }).add(new THREE.CylinderGeometry(0.032, 0.032, 0.038, 14), at(0.046 * s, 0.352, 0.125, Math.PI / 2 - 0.25), { c: '#ffb648', k: 3 }); goggles.loft([{ y: 0.338, z: -0.006, rx: 0.124, rf: 0.128, rb: 0.141 }, { y: 0.366, z: -0.006, rx: 0.122, rf: 0.126, rb: 0.138 }], { seg: 20, sub: 1, paint: { c: '#2a2024', k: 2 } });
  const horns = peak(crown(GT, 0, G), GT); horn(horns, 1); horn(horns, -1);
  const nightcap = peak(crown(M, 0, T), T); for (let i = 0; i < 8; i++) { const u = i / 7; nightcap.add(new THREE.SphereGeometry(0.088 * (1 - u * 0.7), 12, 9), at(0.02 + u * 0.1, 0.41 + Math.sin(u * 2.5) * 0.09 - u * 0.09, -0.03 - u * 0.21), i % 2 ? T : M); } nightcap.add(new THREE.SphereGeometry(0.044, 12, 9), at(0.13, 0.335, -0.265), T);
  const snapper = peak(crown(G, 0, GT), G, 0.17, 0.1); for (let i = 0; i < 4; i++) snapper.add(new THREE.ConeGeometry(0.028, 0.085, 7), at(0, 0.452 - i * i * 0.012, 0.06 - i * 0.062, -0.1 - i * 0.32), GT); for (let i = 0; i < 7; i++) snapper.add(new THREE.ConeGeometry(0.0115, 0.034, 5), at(-0.078 + i * 0.026, 0.248 - (1 - Math.abs(i - 3) / 3) * 0.012, 0.19 + (1 - Math.abs(i - 3) / 3) * 0.06, Math.PI), { c: '#fbf6e6', k: 3 });
  const sprinkle = peak(crown(T, 0.012), T).loft([{ y: 0.335, z: -0.006, rx: 0.124, rf: 0.127, rb: 0.14 }, { y: 0.38, z: -0.008, rx: 0.12, rf: 0.123, rb: 0.132 }, { y: 0.425, z: -0.012, rx: 0.088, rf: 0.092, rb: 0.098 }, { y: 0.455, z: -0.014, rx: 0.04, rf: 0.044, rb: 0.044 }], { seg: 24, sub: 3, paint: G, shape: (y, a) => (y < 0.352 ? 0.05 * Math.sin(a * 7) : 0) }).add(new THREE.SphereGeometry(0.036, 12, 9), at(0, 0.482, -0.012), { c: '#cf2230', k: 3 }); ['#ffe08a', '#8fe0d0', '#ffffff', '#ff8a5a'].forEach((c, i) => { for (let j = 0; j < 4; j++) { const a = i * 1.6 + j * 1.55; sprinkle.add(chunk(0.01, 0.028, 0.01, 0.9, 5), at(Math.sin(a) * 0.112, 0.398 + (j % 2) * 0.014, Math.cos(a) * 0.112 - 0.01, 0.7, a, 0.7), { c, k: 3 }); } });
  const brim = crown(M, 0.05, T).loft([{ y: 0.268, rx: 0.125, rf: 0.125, rb: 0.14 }, { y: 0.274, rx: 0.2, rf: 0.21, rb: 0.21 }, { y: 0.296, rx: 0.262, rf: 0.235, rb: 0.232 }, { y: 0.304, rx: 0.262, rf: 0.235, rb: 0.232 }, { y: 0.286, rx: 0.19, rf: 0.2, rb: 0.2 }, { y: 0.282, rx: 0.122, rf: 0.122, rb: 0.137 }], { seg: 26, sub: 1, paint: M });
  const tophat = new Sculpt().loft([{ y: 0.272, z: -0.006, rx: 0.122, rf: 0.124, rb: 0.139 }, { y: 0.32, z: -0.006, rx: 0.121, rf: 0.123, rb: 0.137 }, { y: 0.42, z: -0.01, rx: 0.121, rf: 0.123, rb: 0.133 }, { y: 0.5, z: -0.014, rx: 0.131, rf: 0.132, rb: 0.14 }, { y: 0.51, z: -0.014, rx: 0.12, rf: 0.122, rb: 0.13 }], { seg: 24, sub: 3, paint: (y) => (y < 0.325 ? T : { t: 1, k: 2 }) }).add(new THREE.CylinderGeometry(0.19, 0.19, 0.014, 26), at(0, 0.276, 0.004, 0.05), { t: 1, k: 2 });
  return { sailor: sailor.build(), goggles: goggles.build(), horns: horns.build(), nightcap: nightcap.build(), snapper: snapper.build(), sprinkle: sprinkle.build(), brim: brim.build(), tophat: tophat.build() };
}
/** Ear guards for batters and runners. */
export function flaps(): THREE.BufferGeometry { const g = new Sculpt(); for (const s of [1, -1]) g.add(chunk(0.03, 0.13, 0.11, 0.6, 12), at(0.122 * s, 0.232, 0.004), { t: 1, k: 3 }).add(chunk(0.02, 0.03, 0.03, 0.9, 8), at(0.136 * s, 0.232, 0), { t: 2 }); return g.loft([{ y: 0.19, z: -0.006, rx: 0.12, rf: 0.1, rb: 0.143 }, { y: 0.28, z: -0.006, rx: 0.124, rf: 0.1, rb: 0.144 }], { seg: 12, sub: 2, arc: [1.7, 2 * Math.PI - 1.7], paint: { t: 1, k: 3 } }).build(); }
