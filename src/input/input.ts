import { emptyPad, type Pad } from '../sim/types';

export type Role = 'bat' | 'pitch' | 'field' | 'run' | 'none';
type Btn = Exclude<keyof Pad, 'x' | 'y'>;
interface KeyMap { left: string[]; right: string[]; up: string[]; down: string[]; smart: string[]; btn: Record<Btn, string[]> }

export const SOLO: KeyMap = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], smart: ['Space', 'Enter'],
  btn: { s: ['KeyK'], e: ['KeyL'], n: ['KeyI'], w: ['KeyJ'], boost: ['ShiftLeft', 'ShiftRight'], go: ['KeyE', 'KeyO'], back: ['KeyQ', 'KeyU'] },
};
export const DUO: [KeyMap, KeyMap] = [
  { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], smart: ['Space'], btn: { s: ['KeyG'], e: ['KeyH'], n: ['KeyT'], w: ['KeyF'], boost: ['ShiftLeft'], go: ['KeyE'], back: ['KeyQ'] } },
  { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], smart: ['Enter'], btn: { s: ['KeyK'], e: ['KeyL'], n: ['KeyI'], w: ['KeyJ'], boost: ['ShiftRight', 'Slash'], go: ['KeyO'], back: ['KeyU'] } },
];
const BTNS: Btn[] = ['s', 'e', 'n', 'w', 'boost', 'go', 'back'];
export type Device = 'keys' | 'pad' | 'touch';

/** Reads keyboard, gamepads and on-screen controls into game pads. */
export class Input {
  down = new Set<string>(); private taps = new Set<string>(); touch: Pad & { smart: boolean } = { ...emptyPad(), smart: false }; private touchTaps = new Set<Btn>(); device: Device = 'keys';
  onKey: (code: string, e: KeyboardEvent) => void = () => {}; onPadPress: (i: number) => void = () => {}; onDevice: () => void = () => {}; private padPrev: boolean[] = []; private stickPrev = '';

  constructor() {
    addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (!e.repeat) { this.down.add(e.code); this.taps.add(e.code); this.setDevice('keys'); } this.onKey(e.code, e); });
    addEventListener('keyup', (e) => this.down.delete(e.code)); addEventListener('blur', () => { this.down.clear(); this.taps.clear(); Object.assign(this.touch, emptyPad(), { smart: false }); });
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.setDevice('touch'); }, { capture: true });
  }
  setDevice(d: Device) { if (d !== this.device) { this.device = d; this.onDevice(); } }
  press(b: Btn, on: boolean) { this.touch[b] = on; if (on) this.touchTaps.add(b); }
  gamepads(): Gamepad[] { return [...(navigator.getGamepads?.() ?? [])].filter((g): g is Gamepad => !!g && g.connected && g.buttons.length >= 8); }

  /** Menu navigation from gamepads. Call once a frame. */
  poll() {
    const g = this.gamepads()[0]; if (!g) return; const now = g.buttons.map((b) => b.pressed); now.forEach((v, i) => { if (v && !this.padPrev[i]) { this.setDevice('pad'); this.onPadPress(i); } }); this.padPrev = now;
    const s = Math.abs(g.axes[0]) > 0.6 ? (g.axes[0] > 0 ? 15 : 14) : Math.abs(g.axes[1]) > 0.6 ? (g.axes[1] > 0 ? 13 : 12) : 0; if (String(s) !== this.stickPrev) { this.stickPrev = String(s); if (s) { this.setDevice('pad'); this.onPadPress(s); } }
  }
  private keys(p: Pad, k: KeyMap, role: Role) {
    const on = (c: string[]) => c.some((x) => this.down.has(x) || this.taps.has(x)); p.x += (on(k.right) ? 1 : 0) - (on(k.left) ? 1 : 0); p.y += (on(k.up) ? 1 : 0) - (on(k.down) ? 1 : 0);
    for (const b of BTNS) if (on(k.btn[b])) p[b] = true; if (on(k.smart) && role !== 'run') p[role === 'field' ? 'go' : 's'] = true; // baserunners look after themselves unless told
  }
  private stick(p: Pad, g: Gamepad) {
    const dz = (v: number) => (Math.abs(v) < 0.22 ? 0 : (v - Math.sign(v) * 0.22) / 0.78), b = (i: number) => !!g.buttons[i]?.pressed; p.x += dz(g.axes[0] ?? 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0); p.y += -dz(g.axes[1] ?? 0) + (b(12) ? 1 : 0) - (b(13) ? 1 : 0);
    if (b(0)) p.s = true; if (b(1)) p.e = true; if (b(2)) p.w = true; if (b(3)) p.n = true; if (b(5)) p.go = true; if (b(4)) p.back = true; if (b(6) || b(7)) p.boost = true;
  }
  /** roles: what each side is doing. players: which sides are human, in player order. */
  read(roles: [Role, Role], players: (0 | 1)[]): [Pad, Pad] {
    const out: [Pad, Pad] = [emptyPad(), emptyPad()], gp = this.gamepads();
    if (players.length === 1) {
      const s = players[0], p = out[s]; this.keys(p, SOLO, roles[s]); if (gp[0]) this.stick(p, gp[0]); const t = this.touch; p.x += t.x; p.y += t.y; for (const b of BTNS) if (t[b] || this.touchTaps.has(b)) p[b] = true;
    } else if (players.length === 2) {
      players.forEach((s, i) => this.keys(out[s], DUO[i], roles[s])); if (gp.length >= 2) { this.stick(out[players[0]], gp[0]); this.stick(out[players[1]], gp[1]); } else if (gp.length === 1) this.stick(out[players[1]], gp[0]);
    }
    for (const p of out) { p.x = Math.max(-1, Math.min(1, p.x)); p.y = Math.max(-1, Math.min(1, p.y)); }
    return out;
  }
  /** A quick tap can start and end between two sim steps. Taps are kept until a step has seen them. */
  consumed() { this.taps.clear(); this.touchTaps.clear(); }
}
