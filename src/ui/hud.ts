import { BASES, basePos, Match, RACKET_MAX, RELEASE_TICK, type GameEvent } from '../sim/match';
import { PITCH_INFO } from '../sim/teams';
import { DIFFICULTY_NAMES, type Pad, type Side } from '../sim/types';
import type { Device, Input, Role } from '../input/input';
import type { View } from '../render/view';
import { emblem } from './art';

type Btn = Exclude<keyof Pad, 'x' | 'y'>;
const $ = <T extends HTMLElement>(r: ParentNode, s: string) => r.querySelector(s) as T;
export const KEYCAPS: Record<'solo' | 'p1' | 'p2' | 'pad', Record<Btn | 'move' | 'smart', string>> = {
  solo: { s: 'K', e: 'L', n: 'I', w: 'J', boost: 'SHIFT', go: 'E', back: 'Q', move: 'WASD', smart: 'SPACE' },
  p1: { s: 'G', e: 'H', n: 'T', w: 'F', boost: 'L SHIFT', go: 'E', back: 'Q', move: 'WASD', smart: 'SPACE' },
  p2: { s: 'K', e: 'L', n: 'I', w: 'J', boost: 'R SHIFT', go: 'O', back: 'U', move: 'ARROWS', smart: 'ENTER' },
  pad: { s: 'A', e: 'B', n: 'Y', w: 'X', boost: 'RT', go: 'RB', back: 'LB', move: 'STICK', smart: 'A' },
};
export function labels(m: Match, side: Side, role: Role): Partial<Record<Btn | 'move', string>> {
  if (role === 'bat') { const steal = m.runners.some((r) => r.p < 3), derby = m.o.mode === 'derby'; return { move: 'Aim', s: 'Swing', e: 'Power', w: derby ? undefined : 'Bunt', n: derby || m.o.mode === 'practice' || m.shot ? undefined : 'Call it', boost: '+ Wallop', go: steal && !derby ? 'Steal' : undefined, back: m.phase === 'pitch' && !derby ? 'Duck' : undefined }; }
  if (role === 'pitch') { const p = m.pitcher.pitches.map((i) => PITCH_INFO[i].name); return { move: 'Aim', s: p[0], e: p[1], w: p[2], n: p[3], boost: '+ Nasty', go: 'Brushback', back: m.runners.length ? 'Pick off' : undefined }; }
  if (role === 'field') { const has = m.holder >= 0; return { move: 'Run', e: '1st', n: '2nd', w: '3rd', s: 'Home', boost: has ? 'Cannon' : 'Sprint', go: has ? 'Smart throw' : 'Dive / leap', back: has ? undefined : 'Switch' }; }
  if (role === 'run') return { e: 'To 1st', n: 'To 2nd', w: 'To 3rd', s: 'To home', boost: 'Sprint / charge', go: 'All go', back: 'All back' };
  void side; return {};
}

export class Hud {
  root: HTMLElement; private cache = new Map<HTMLElement, string>(); private calls: { t: string; s: string; c: string; d: number }[] = []; private callT = 0; private capT = 0; private fbAt = -1; private dots: SVGCircleElement[]; private el: Record<string, HTMLElement> = {}; private touchKey = ''; private lastRole = ''; private lastOrder = -1;
  onPause: () => void = () => {};
  constructor(parent: HTMLElement, private input: Input) {
    this.root = document.createElement('div'); this.root.id = 'hud'; this.root.hidden = true;
    const side = (k: string) => `<div class="tk-side ${k}"><div class="tk-top"><span class="tk-em"></span><b class="tk-ab"></b><span class="tk-sc">0</span></div><div class="fuse" title="Mischief"><i></i></div><div class="racket" title="Racket">${'<i></i>'.repeat(RACKET_MAX)}</div></div>`;
    this.root.innerHTML = `<div class="ticket">${side('a')}<div class="tk-mid"><div class="tk-inn"><i class="arr"></i><b></b></div><svg class="mini" viewBox="-26 -42 52 50"><path d="M0 4L-19-15 0-34 19-15z"/><rect class="b1" x="14" y="-20" width="10" height="10"/><rect class="b2" x="-5" y="-39" width="10" height="10"/><rect class="b3" x="-24" y="-20" width="10" height="10"/>${'<circle r="4.2"/>'.repeat(4)}</svg><div class="tk-cnt"><b class="bs"></b><span class="outs"><i></i><i></i><i></i></span></div></div>${side('h')}</div>
    <div class="caption"><span></span></div><button class="pausebtn" aria-label="Pause"><i></i><i></i></button>
    <div class="card bat"><div class="ct"></div><div class="cs"></div></div><div class="card pit"><div class="ct"></div><div class="cs"></div></div>
    <div class="callout"><b></b><span></span></div><div class="feedback"><div class="fbar"><i></i></div><b></b></div><div class="meter"><i></i><u></u></div>
    <div class="hints h1"></div><div class="hints h2"></div>${[0, 1, 2, 3].map((i) => `<div class="tag t${i}"></div>`).join('')}<div class="tip"></div>
    <div class="touch"><div class="tstick"><i></i></div>${(['n', 'w', 'e', 's', 'go', 'back', 'boost'] as Btn[]).map((b) => `<button class="tb tb-${b}" data-b="${b}"><span></span></button>`).join('')}</div>`;
    parent.append(this.root); for (const c of ['ticket', 'caption', 'callout', 'feedback', 'meter', 'touch', 'tip']) this.el[c] = $(this.root, '.' + c); this.dots = [...this.root.querySelectorAll('circle')] as SVGCircleElement[];
    $(this.root, '.pausebtn').addEventListener('click', () => this.onPause()); this.bindTouch();
  }
  private bindTouch() {
    const t = this.input.touch, pad = this.el.touch, st = $(pad, '.tstick'), nub = $(st, 'i'); let id = -1, ox = 0, oy = 0;
    const move = (e: PointerEvent) => { const R = 46; let dx = (e.clientX - ox) / R, dy = (e.clientY - oy) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } const dead = l < 0.18 ? 0 : 1; t.x = dx * dead; t.y = -dy * dead; nub.style.transform = `translate(${dx * R}px,${dy * R}px)`; };
    pad.addEventListener('pointerdown', (e) => { if ((e.target as HTMLElement).closest('.tb') || id >= 0) return; id = e.pointerId; const r = st.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2; if (Math.hypot(e.clientX - ox, e.clientY - oy) > r.width) { ox = e.clientX; oy = e.clientY; } pad.setPointerCapture(id); move(e); e.preventDefault(); });
    pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); }); const up = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; t.x = t.y = 0; nub.style.transform = ''; }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
    for (const b of pad.querySelectorAll<HTMLElement>('.tb')) { const k = b.dataset.b as Btn; if (k === 'boost') { b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.arm(!t.boost); }); continue; } // tap to arm, so it needs no third thumb
      const on = (v: boolean) => (e: Event) => { e.preventDefault(); e.stopPropagation(); this.input.press(k, v); b.classList.toggle('on', v); }; b.addEventListener('pointerdown', (e) => { on(true)(e); }); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, on(false)); b.addEventListener('contextmenu', (e) => e.preventDefault()); }
  }
  private arm(on: boolean) { this.input.touch.boost = on; $(this.el.touch, '.tb-boost').classList.toggle('on', on); }
  private set(e: HTMLElement, v: string, html = false) { if (this.cache.get(e) !== v) { this.cache.set(e, v); if (html) e.innerHTML = v; else e.textContent = v; } }
  private cls(e: HTMLElement, c: string, on: boolean) { if (e.classList.contains(c) !== on) e.classList.toggle(c, on); }

  begin(m: Match) {
    this.calls = []; this.callT = 0; this.capT = 0; this.fbAt = -1; this.cls(this.el.callout, 'show', false); this.cls(this.el.caption, 'show', false); this.touchKey = '';
    m.teams.forEach((t, i) => { const s = $(this.root, i ? '.tk-side.h' : '.tk-side.a'); this.set($(s, '.tk-em'), emblem(t.team, 30), true); this.set($(s, '.tk-ab'), t.team.abbr); s.style.setProperty('--c', t.team.c1); });
    this.cls(this.root, 'derby', m.o.mode === 'derby'); this.cls(this.root, 'practice', m.o.mode === 'practice');
  }
  call(t: string, s = '', c = 'yel', d = 1.1) { this.calls = this.calls.slice(-1); this.calls.push({ t, s, c, d }); if (this.callT > 0.45) this.callT = 0.45; }
  caption(s: string) { if (!s) return; this.set($(this.el.caption, 'span'), s); this.capT = 2.6 + s.length * 0.025; }
  tip(s: string) { this.set(this.el.tip, s, true); this.cls(this.el.tip, 'show', !!s); this.cls(this.root, 'tipping', !!s); }

  update(m: Match, dt: number, o: { roles: [Role, Role]; players: (0 | 1)[]; device: Device; hints: boolean; view: View; pads: number }) {
    const b = m.board, derby = m.o.mode === 'derby', prac = m.o.mode === 'practice';
    m.teams.forEach((t, i) => {
      const s = $(this.root, i ? '.tk-side.h' : '.tk-side.a'); this.set($(s, '.tk-sc'), String(derby ? t.derby : b.score[i])); const f = $(s, '.fuse i'); f.style.transform = `scaleX(${(t.mischief / 100).toFixed(3)})`; this.cls(s, 'ruckus', t.ruckus); this.cls(s, 'atbat', m.bat === i); this.cls($(s, '.fuse'), 'ready', t.mischief >= 25);
      s.querySelectorAll('.racket i').forEach((d, k) => this.cls(d as HTMLElement, 'on', t.ruckus || k < t.racket));
    });
    this.set($(this.root, '.tk-inn b'), derby ? `${m.derbyLeft(m.bat)} left` : prac ? 'cage' : String(b.inning)); this.cls($(this.root, '.arr'), 'down', b.half === 1); $(this.root, '.arr').hidden = derby || prac;
    this.set($(this.root, '.bs'), derby ? 'outs' : `${b.balls}-${b.strikes}`); this.root.querySelectorAll('.outs i').forEach((d, k) => this.cls(d as HTMLElement, 'on', k < Math.min(3, b.outs + (m.live && m.phase === 'live' ? m.live.outs : 0))));
    m.bases.forEach((r, i) => this.cls($(this.root, `.b${i + 1}`), 'on', !!r && m.phase !== 'live' && m.phase !== 'homer'));
    const run = m.phase === 'live' || m.phase === 'homer' ? m.runners.filter((r) => r.state === 'run') : []; this.dots.forEach((d, i) => { const r = run[i]; d.style.display = r ? '' : 'none'; if (r) { const p = basePos(r.p); d.setAttribute('cx', (p.x * 1.12).toFixed(1)); d.setAttribute('cy', (4 - p.z * 1.12).toFixed(1)); } });
    // cards
    const at = m.phase === 'ready' || m.phase === 'windup' || m.phase === 'pitch' || (m.phase === 'result' && !m.live), bc = $(this.root, '.card.bat'), pc = $(this.root, '.card.pit'); this.cls(bc, 'show', at); this.cls(pc, 'show', at && !derby);
    if (at) {
      const p = m.batter, st = m.batT.stats[m.batT.order % 9], bar = (n: string, v: number) => `<span><em>${n}</em><i style="--v:${v}"></i></span>`;
      this.set($(bc, '.ct'), `<small>${p.pos} bats ${p.bat === 'L' ? 'left' : 'right'}${m.rattled ? ' · rattled' : ''}${m.shot ? ' · called it' : ''}</small><b>${p.name}</b>`, true); this.set($(bc, '.cs'), `${bar('Con', p.con)}${bar('Pow', p.pow)}${bar('Spd', p.spd)}<u>${derby || prac ? '' : `${st.h} for ${st.ab}${st.hr ? `, ${st.hr} HR` : ''}`}</u>`, true); bc.style.setProperty('--c', m.batT.team.c1);
      const q = m.pitcher; this.set($(pc, '.ct'), `<small>Pitching ${q.arm_ === 'L' ? 'lefty' : 'righty'}</small><b>${q.name}</b>`, true); this.set($(pc, '.cs'), `${bar('Heat', q.heat)}${bar('Junk', q.junk)}${bar('Ctl', q.ctl)}<span class="arm"><em>Arm</em><i style="--v:${Math.round(m.defT.arm / 10)}"></i></span>`, true); pc.style.setProperty('--c', m.defT.team.c1);
    }
    // release meter for a human pitcher
    const meter = m.phase === 'windup' && o.players.includes(m.def) && !m.pick?.brush && !derby && !m.fungo; this.cls(this.el.meter, 'show', meter); if (meter) $(this.el.meter, 'i').style.left = `${Math.min(100, ((m.pick?.released || m.pt) / (RELEASE_TICK * 1.47)) * 100)}%`;
    // timing feedback
    const fb = m.feedback; if (fb && fb.at !== this.fbAt && o.players.includes(m.bat)) { this.fbAt = fb.at; const e = this.el.feedback; this.set($(e, 'b'), fb.grade); $(e, '.fbar i').style.left = `${50 + Math.max(-48, Math.min(48, fb.timing * 380))}%`; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
    // callouts
    if (this.callT > 0) this.callT -= dt; if (this.callT <= 0) { const c = this.calls.shift(), e = this.el.callout; if (c) { this.callT = c.d; this.set($(e, 'b'), c.t); this.set($(e, 'span'), c.s); e.dataset.c = c.c; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); } else this.cls(e, 'show', false); }
    if (this.capT > 0) this.capT -= dt; this.cls(this.el.caption, 'show', this.capT > 0);
    // control labels
    const touch = o.device === 'touch' && o.players.length === 1; this.cls(this.el.touch, 'show', touch); this.cls(this.root, 'istouch', touch);
    const me = o.players[0], role = o.players.length ? o.roles[me] : 'none', cap = (i: number) => (o.device === 'pad' && o.players.length === 1 ? KEYCAPS.pad : o.players.length === 1 ? KEYCAPS.solo : (o.pads >= 2 || (o.pads === 1 && i === 1) ? KEYCAPS.pad : i ? KEYCAPS.p2 : KEYCAPS.p1));
    if (touch && (role !== this.lastRole || m.batT.order !== this.lastOrder)) { this.lastRole = role; this.lastOrder = m.batT.order; this.arm(false); }
    if (touch) { const l = labels(m, me, role), k = JSON.stringify(l) + role; if (k !== this.touchKey) { this.touchKey = k; for (const e of this.el.touch.querySelectorAll<HTMLElement>('.tb')) { const t = l[e.dataset.b as Btn]; $(e, 'span').textContent = (t ?? '').replace('+ ', ''); e.classList.toggle('off', !t); } } }
    for (const i of [0, 1]) { const e = $(this.root, i ? '.h2' : '.h1'), s = o.players[i], r = s === undefined ? 'none' : o.roles[s], show = o.hints && !touch && s !== undefined && r !== 'none'; this.cls(e, 'show', show); if (!show) continue; const l = labels(m, s, r), K = cap(i); this.set(e, `${o.players.length > 1 ? `<b class="who">${m.teams[s].team.abbr}</b>` : ''}${(['move', 's', 'e', 'w', 'n', 'boost', 'go', 'back'] as const).filter((k) => l[k]).map((k) => `<span><kbd>${K[k]}</kbd>${l[k]}</span>`).join('')}`, true); }
    this.cls(this.root, 'duo', o.players.length > 1);
    // base tags in the field
    const tagSide = o.players.find((s) => o.roles[s] === 'field') ?? o.players.find((s) => o.roles[s] === 'run'), liveTags = m.phase === 'live' && tagSide !== undefined && !m.live?.endAt; const L = tagSide === undefined ? null : cap(o.players.indexOf(tagSide));
    for (let i = 0; i < 4; i++) { const e = $(this.root, `.t${i}`), p = liveTags ? o.view.project(BASES[i].x, 2.9, BASES[i].z) : null, on = !!p && p.x > -20 && p.x < o.view.w + 20 && p.y > 0 && p.y < o.view.h; this.cls(e, 'show', on); if (on) { this.set(e, touch ? ['H', '1', '2', '3'][i] : L![(['s', 'e', 'n', 'w'] as const)[i]]); e.style.transform = `translate(${p!.x.toFixed(1)}px,${p!.y.toFixed(1)}px) translate(-50%,-100%)`; this.cls(e, 'hot', m.runners.some((r) => r.state === 'run' && r.goal % 4 === i && r.goal !== r.p)); } }
  }
}
export const difficultyName = (d: number) => DIFFICULTY_NAMES[d];
export type { GameEvent };
