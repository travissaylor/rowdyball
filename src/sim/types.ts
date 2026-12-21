export type Side = 0 | 1; // 0 = away (bats first), 1 = home
export type Half = 0 | 1;
export type Pos = 'P' | 'C' | '1B' | '2B' | 'SS' | '3B' | 'LF' | 'CF' | 'RF';
export type Difficulty = 0 | 1 | 2;
export const DIFFICULTY_NAMES = ['Sandlot', 'Rowdy', 'Riot'] as const;

export interface V3 { x: number; y: number; z: number }

/** One controller. Every human and CPU decision goes through this. */
export interface Pad {
  x: number; y: number;           // stick: +x is toward first base, +y is toward center field
  s: boolean; e: boolean; n: boolean; w: boolean; // button diamond = home, first, second, third
  boost: boolean; go: boolean; back: boolean;
}
export const emptyPad = (): Pad => ({ x: 0, y: 0, s: false, e: false, n: false, w: false, boost: false, go: false, back: false });

export type PitchId = 'heater' | 'hook' | 'skidder' | 'molasses' | 'anvil' | 'moth' | 'trapdoor';

export interface Player {
  name: string; pos: Pos; bat: 'L' | 'R'; arm_: 'L' | 'R';
  con: number; pow: number; spd: number; glv: number; arm: number; brn: number;
  /** Pitcher only. */
  heat: number; junk: number; ctl: number; pitches: PitchId[];
  look: { h: number; w: number; skin: number; hair: number; beard: boolean };
}

export type HatKind = 'sailor' | 'goggles' | 'horns' | 'nightcap' | 'snapper' | 'sprinkle' | 'brim' | 'tophat';

export interface Team {
  id: string; city: string; name: string; abbr: string; park: string; hat: HatKind;
  c1: string; c2: string; c3: string; // jersey, trim, trousers
  motto: string; blurb: string;
  ratings: { bat: number; pow: number; run: number; field: number; pitch: number };
  lineup: Player[];   // nine, in batting order, includes the starting pitcher
  reliever: Player;
}
