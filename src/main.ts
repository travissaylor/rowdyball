import './ui/style.css';
import { Input, type Role } from './input/input';
import { Sound } from './audio/sound';
import { View } from './render/view';
import { nextGame, recordGame } from './season';
import { save, store } from './save';
import { Match, type GameEvent, type MatchOpts } from './sim/match';
import { TEAMS } from './sim/teams';
import { PARKS } from './sim/parks';
import { emptyPad, type Side } from './sim/types';
import { Hud } from './ui/hud';
import { line } from './ui/lines';
import { Menus, type Start } from './ui/menus';

/** How fast the clock runs while the ball is moving, by game speed setting. The rules engine itself never changes. */
const PACE = [0.74, 0.87, 1] as const;
const DT = 1 / 60, canvas = document.getElementById('game') as HTMLCanvasElement, ui = document.getElementById('ui')!;
const input = new Input(), sound = new Sound(), hud = new Hud(ui, input);

class Game {
  view = new View(canvas); match!: Match; start: Start | null = null; players: (0 | 1)[] = []; attract = true; paused = false; /** Test hooks, reachable only with ?debug. */ speed = 1; onTick: (() => void) | null = null;
  private acc = 0; private freeze = 0; private slow = 0; private last = 0; private slowFrames = 0; private frames = 0; private auto = 1; private coach = 0; private hold = 0; private ended = false; menus: Menus;
  constructor() {
    this.menus = new Menus(ui, {
      start: (s) => this.begin(s), resume: () => this.resume(), restart: () => this.begin(this.start!), quit: () => this.title(), again: () => { if (this.start?.kind === 'season') { this.title(); this.menus.open('season', true); } else this.begin(this.start!); },
      sound: (n) => sound.play(n), settings: () => this.applySettings(), canBullpen: () => this.players.some((s) => s === this.match.def) && this.match.phase === 'ready' && !this.match.defT.reliever && this.match.o.mode === 'game', bullpen: () => this.match.changePitcher(this.match.def),
    });
    hud.onPause = () => this.pause();
    input.onKey = (c, e) => this.key(c, e); input.onPadPress = (i) => this.padPress(i);
    for (const ev of ['pointerdown', 'keydown'] as const) addEventListener(ev, () => sound.start(), { capture: true });
    addEventListener('resize', () => this.resize()); document.addEventListener('visibilitychange', () => { sound.suspend(document.hidden); if (document.hidden && !this.attract && !this.paused && this.match.phase !== 'final') this.pause(); });
    this.applySettings(); this.title(); requestAnimationFrame((t) => { this.last = t; this.loop(t); });
  }

  applySettings() { const s = store.settings; Object.assign(sound.vol, { music: s.music, sfx: s.sfx, voice: s.voice }); sound.setVolumes(); this.view.reduced = s.reduced; this.view.fx.amount = s.reduced ? 0.5 : 1; document.documentElement.classList.toggle('calm', s.reduced); this.view.quality = s.quality === 3 ? (matchMedia('(pointer: coarse)').matches ? 1 : 2) : s.quality; this.resize(); }
  resize() { const w = innerWidth, h = innerHeight, q = store.settings.quality, cap = q === 0 ? 0.75 : q === 1 ? 1 : q === 2 ? 2 : 1.5 * this.auto; this.view.resize(w, h, Math.min(devicePixelRatio || 1, cap) * (q === 3 && this.auto < 1 && devicePixelRatio <= 1 ? this.auto : 1)); this.stale = true; }

  title() {
    this.attract = true; this.paused = false; this.players = []; this.start = null; this.ended = false; this.view.mode = 'title'; hud.root.hidden = true; sound.music('title'); this.demo(); this.menus.isTour = false; this.menus.open('title');
  }
  private demo() { const r = (n: number) => Math.floor(Math.random() * n), a = r(8), b = (a + 1 + r(7)) % 8; this.load({ seed: r(1e9), away: TEAMS[a].id, home: TEAMS[b].id, park: PARKS[r(5)].id, innings: 3, difficulty: 1, human: [false, false] }); }
  private load(o: MatchOpts) { this.match = new Match(o); this.view.setMatch(this.match); this.view.capture(); this.acc = 0; this.freeze = 0; this.slow = 0; this.ended = false; hud.begin(this.match); }

  begin(s: Start) {
    this.start = s; this.attract = false; this.paused = false; this.menus.close(); this.view.mode = 'auto'; hud.root.hidden = false; this.coach = 0; hud.tip('');
    const seed = Math.floor(Math.random() * 2 ** 31), mercy = store.settings.mercy ? 15 : 0; this.menus.isTour = s.kind === 'season';
    if (s.kind === 'season') { const t = store.season!, g = nextGame(t)!; this.players = [g.home ? 1 : 0]; this.load({ seed, away: g.home ? g.opp : t.team, home: g.home ? t.team : g.opp, park: g.park, innings: t.innings, difficulty: t.difficulty, human: [!g.home, g.home], mercy }); }
    else if (s.kind === 'derby') { this.players = s.duo ? [0, 1] : [0]; this.load({ seed, away: s.away, home: s.home, park: s.park, innings: 1, difficulty: s.difficulty, human: [true, s.duo], mode: 'derby' }); }
    else if (s.kind === 'practice') { const def = s.drill !== 'bat', o = TEAMS.find((t) => t.id !== s.team)!.id; this.players = [def ? 1 : 0]; this.load({ seed, away: def ? o : s.team, home: def ? s.team : o, park: s.park, innings: 9, difficulty: s.difficulty, human: [!def, def], mode: 'practice', drill: s.drill }); }
    else { const duo = s.kind === 'duo'; this.players = duo ? (s.me ? [1, 0] : [0, 1]) : [s.me]; this.load({ seed, away: s.away, home: s.home, park: s.park, innings: s.innings, difficulty: s.difficulty, human: duo ? [true, true] : [s.me === 0, s.me === 1], mercy }); }
    sound.music(s.kind === 'derby' ? 'derby' : 'game'); sound.play('bell'); if (s.kind !== 'practice') this.say('open', 0.5); this.view.t = 0;
  }
  pause() { if (this.attract || this.paused || this.match.phase === 'final') return; this.paused = true; this.menus.open('pause'); sound.music(null); }
  resume() { this.paused = false; this.menus.close(); sound.music(this.match.o.mode === 'derby' ? 'derby' : 'game'); input.consumed(); }

  private key(c: string, e: KeyboardEvent) {
    if (e.repeat && (c === 'Escape' || c === 'KeyP')) return; // holding pause must not flicker it
    const m = this.menus; if (m.screen !== 'none') {
      const d: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (d[c]) { m.move(...d[c]); e.preventDefault(); } else if (c === 'Escape') m.back(); else if (c === 'Space' && !(document.activeElement instanceof HTMLButtonElement)) e.preventDefault(); return;
    }
    if (c === 'Escape' || c === 'KeyP') { this.pause(); e.preventDefault(); } else if (/^(Arrow|Space|Slash|Enter|Tab)/.test(c)) e.preventDefault();
  }
  private padPress(i: number) { sound.start(); const m = this.menus; if (m.screen === 'none') { if (i === 9) this.pause(); return; } if (i === 0) m.click(); else if (i === 1 || i === 9) m.back(); else if (i >= 12) { const d = [[0, -1], [0, 1], [-1, 0], [1, 0]][i - 12]; if (d) m.move(d[0], d[1]); } }

  roles(): [Role, Role] {
    const m = this.match, f = (s: Side): Role => { switch (m.phase) { case 'ready': case 'windup': case 'pitch': return s === m.bat ? 'bat' : m.o.mode === 'derby' || m.fungo ? 'none' : 'pitch'; case 'live': return m.o.mode === 'derby' ? 'none' : s === m.bat ? 'run' : 'field'; default: return 'none'; } }; return [f(0), f(1)];
  }

  // ---------------------------------------------------------------- loop
  private draw(alpha: number, dt: number) { this.stale = false; this.view.render(alpha, dt, { human: this.match.o.human, two: this.players.length > 1, hints: store.settings.hints }); }
  private loop = (t: number) => {
    requestAnimationFrame(this.loop); const raw = (t - this.last) / 1000; this.last = t; const dt = Math.min(0.1, Math.max(0, raw)); input.poll(); this.watchSpeed(raw);
    if (!this.paused && !(this.menus.screen !== 'none' && !this.attract)) {
      const roles = this.roles(), clock = this.clock(); this.acc += dt * this.speed * clock; if (this.slow > 0) this.slow -= dt; let n = 0;
      while (this.acc >= DT) { this.acc -= DT; if (this.freeze > 0) { this.freeze--; continue; } if (++n > 6 * this.speed) { this.acc = 0; break; } this.onTick?.(); this.view.capture(); this.match.step(input.read(roles, this.players)); input.consumed(); if (this.match.events.length) { this.view.onEvents(this.match.events); if (!this.attract) for (const e of this.match.events) this.direct(e); } }
      if (this.match.phase === 'final' && !this.ended) { this.ended = true; this.hold = this.attract ? 1 : 3.4; } if (this.ended && this.hold > 0) { this.hold -= dt; if (this.hold <= 0) { if (this.attract) this.demo(); else this.finish(); } }
      this.draw(this.freeze > 0 ? 1 : this.acc / DT, this.freeze > 0 ? dt * 0.15 : dt * clock);
      if (!this.attract) { hud.update(this.match, dt, { roles, players: this.players, device: input.device, hints: store.settings.hints, view: this.view, pads: input.gamepads().length }); if (this.coach < 5) this.teach(); }
    } else if (this.stale) this.draw(1, 0); // resizing clears the canvas, so repaint it behind the pause menu
    const m = this.match, loud = Math.max(m.teams[0].ruckus || m.teams[1].ruckus ? 1 : 0, m.board.inning >= m.board.innings && Math.abs(m.board.score[0] - m.board.score[1]) <= 1 ? 0.3 : 0); sound.hype = this.attract ? 0 : loud; sound.crowd(this.attract ? 0.25 : this.paused ? 0.1 : 1, this.view.cheer); sound.tick();
  };
  /** Drop resolution a notch when a machine cannot hold frame rate. Only in Auto. */
  private watchSpeed(raw: number) { if (store.settings.quality !== 3 || raw > 0.25 || document.hidden) return; this.frames++; if (raw > 0.0215) this.slowFrames++; if (this.frames >= 150) { if (this.slowFrames > 75 && this.auto > 0.5) { this.auto = Math.max(0.5, this.auto - 0.17); this.resize(); } this.frames = this.slowFrames = 0; } }

  /** Slows time while there is something to react to, and lets the walk between plays run at normal speed. */
  private clock() { const p = this.match.phase, busy = p === 'pitch' || p === 'live' || p === 'homer'; return (busy ? PACE[this.attract ? 1 : store.settings.pace] : 1) * (this.slow > 0 ? 0.4 : 1); }

  private say(k: string, hype = 0.4) { const l = line(k); hud.caption(l); sound.say(l, hype); }
  private stop(n: number) { if (!store.settings.reduced) this.freeze = Math.max(this.freeze, n); }
  private slowmo(s: number) { if (!store.settings.reduced) this.slow = s; }

  /** Turns rule-engine events into noise, words and drama. */
  private direct(e: GameEvent) {
    const m = this.match, mine = e.side !== undefined && this.players.includes(e.side) && this.players.length === 1, theirs = e.side !== undefined && !mine && this.players.length === 1, q = e.q ?? 0, prac = m.o.mode === 'practice', nm = e.name ?? '';
    switch (e.t) {
      case 'windup': sound.play('windup'); break; case 'pitch': sound.play(q ? 'nasty' : 'pitch'); if (q) hud.call('Nasty', '', 'sm', 0.6); break;
      case 'swing': sound.play(q ? 'wallop' : 'swing'); break; case 'bunt': sound.play('tick'); break;
      case 'crack': sound.play(q > 0.28 ? 'crack' : 'tick', q); this.stop(Math.round(1 + q * (e.s === 'power' ? 7 : 4))); break;
      case 'miss': break; case 'bounce': sound.play('bounce', Math.min(1, q / 15)); break;
      case 'wall': sound.play(m.park.id === 'crucible' ? 'clang' : 'thunk'); if (q > 12 && Math.random() < 0.5) this.say('wall', 0.6); break;
      case 'bumper': sound.play('bumper'); this.say('bumper', 0.7); break; case 'vent': sound.play('vent'); this.say('vent', 0.7); break; case 'splat': sound.play('splat'); this.say('mud', 0.3); break;
      case 'throw': sound.play(q ? 'cannon' : 'throw'); break; case 'leap': sound.play('leap'); break; case 'dive': sound.play('dive'); break;
      case 'catch': sound.play(e.s === 'throw' ? 'mitt' : 'glove'); if (q === 3) { this.slowmo(0.5); hud.call('Robbed', nm, 'blu', 1.5); this.say('robbed', 1); } else if (q && e.s === 'fly') { this.slowmo(0.25); this.say('dive', 0.7); } break;
      case 'wild': case 'fumble': sound.play('fumble'); this.say('error'); break;
      case 'call': if (e.s === 'ball') { sound.play('ball'); hud.call('Ball', '', 'sm', 0.55); } else { sound.play('mitt'); sound.play('strike'); hud.call('Strike', e.s === 'looking' ? 'Looking' : '', 'sm', 0.55); } break;
      case 'foul': sound.play('strike'); hud.call('Foul', '', 'sm', 0.55); break; case 'infieldfly': hud.call('Infield fly', 'Batter is out', 'sm', 1); this.say('infieldfly'); break;
      case 'strikeout': sound.play('out'); hud.call('Strikeout', nm, mine ? 'yel' : 'red', 1.1); this.say(e.s === 'looking' ? 'looking' : 'strikeout', 0.6); break;
      case 'walk': sound.play('good'); hud.call('Walk', nm, 'wht', 0.9); this.say('walk', 0.2); break; case 'brush': hud.call('Brushback', '', 'red', 0.8); this.say('brush'); break; case 'duck': sound.play('dive'); break;
      case 'hbp': sound.play('bash'); this.stop(6); hud.call('Beaned', 'Take your base', 'red', 1.2); this.say('hbp', 0.8); break; case 'ejected': sound.play('bad'); hud.call('Ejected', 'Reliever coming in', 'red', 1.5); this.say('ejected', 1); break; case 'reliever': hud.call('New arm', nm, 'sm', 1); this.say('reliever', 0.2); break;
      case 'bash': sound.play('bash'); this.stop(9); this.slowmo(0.4); hud.call(q ? 'Flattened' : 'Stonewalled', e.s ?? '', q ? 'yel' : 'blu', 1.2); this.say(q ? 'bashwin' : 'bashlose', 0.9); break;
      case 'trip': sound.play('trip'); hud.call('Tripped', nm, 'red', 0.8); this.say('trip', 0.2); break;
      case 'out': sound.play('out'); if (e.n === 2) { hud.call('Double play', '', 'blu', 1.2); this.say('dp', 0.8); } else if (e.n === 3) { hud.call('Triple play', '', 'blu', 1.6); this.say('tp', 1); } else if (e.s !== 'STONEWALLED' && e.s !== 'ROBBED') { hud.call('Out', e.s === 'CAUGHT' ? '' : e.s!.toLowerCase(), 'sm', 0.75); if (m.live?.kind === 'steal') this.say('caught'); } break;
      case 'homer': { sound.play('homer'); this.stop(5); const n = q; hud.call(m.o.mode === 'derby' ? `${e.n} feet` : n === 4 ? 'Grand slam' : 'Home run', m.o.mode === 'derby' ? nm : `${nm}, ${e.n} feet`, theirs ? 'red' : 'yel', 2.1); this.say(n === 4 ? 'slam' : 'homer', 1); if (mine || this.players.length === 2) { store.records.longest = Math.max(store.records.longest, e.n!); save(); } break; }
      case 'hit': if (prac) break; hud.call(['', 'Single', 'Double', 'Triple', 'All the way'][e.n!] || 'Hit', nm, theirs ? 'red' : 'yel', 1); this.say(['single', 'single', 'double', 'triple', 'round'][e.n!], 0.3 + e.n! * 0.2); sound.play(theirs ? 'bad' : 'good'); break;
      case 'ruledouble': hud.call('Bounced out', 'Two bases for everybody', 'wht', 1.2); break; case 'score': sound.play(theirs ? 'bad' : 'good'); break; case 'stole': sound.play('good'); hud.call('Stolen', '', 'yel', 1); this.say('steal', 0.6); break;
      case 'stealon': hud.call('Steal is on', nm, 'sm', 0.7); sound.play('ui'); break; case 'stealoff': hud.call('Steal is off', '', 'sm', 0.6); break;
      case 'callshot': sound.play('taunt'); hud.call('Called it', nm, 'sm', 0.9); this.say('callshot'); break; case 'shotmade': this.say('shotmade', 0.9); break; case 'rattled': hud.call('Rattled', nm, 'sm', 0.8); break;
      case 'ruckus': sound.play('ruckus'); hud.call('Ruckus', m.teams[e.side!].team.name, 'yel', 1.8); this.say('ruckus', 1); break; case 'hush': sound.play('hush'); hud.call('Hushed', '', 'blu', 0.9); this.say('hush', 0.1); break;
      case 'derbyout': sound.play('out'); hud.call(e.s!.toLowerCase(), '', 'sm', 0.7); break; case 'swingoff': hud.call('Swing-off', 'Two more each', 'wht', 1.6); break;
      case 'side': sound.play('bell'); hud.call(m.o.mode === 'derby' ? 'Switch' : `${m.board.half ? 'Bottom' : 'Top'} ${m.board.inning}`, `${m.batT.team.name} ${m.o.mode === 'derby' ? 'swinging' : 'batting'}`, 'wht', 1.7); if (m.board.inning > m.board.innings && !m.board.half) this.say('extra', 0.7); else if (Math.random() < 0.5) this.say('side', 0.2); break;
      case 'final': sound.play('homer'); hud.call(m.board.walkoff ? 'Walk-off' : 'Ball game', '', 'yel', 3); this.say(m.board.walkoff ? 'walkoff' : 'win', 1); break;
    }
  }

  /** First-game coaching: one tip at a time, gone once it has been used. */
  private teach() {
    const m = this.match, me = this.players[0]; if (this.players.length !== 1 || m.o.mode === 'derby' && this.coach > 1) return; const t = input.device === 'touch', K = (k: string, w: string) => (t ? `<b>${w}</b>` : input.device === 'pad' ? `<kbd>${{ K: 'A', L: 'B', WASD: 'STICK', SPACE: 'RB' }[k] ?? k}</kbd>` : `<kbd>${k}</kbd>`);
    const bat = m.bat === me && (m.phase === 'ready' || m.phase === 'windup' || m.phase === 'pitch'), pit = m.def === me && (m.phase === 'ready' || m.phase === 'windup') && m.o.mode !== 'derby' && !m.fungo, fld = m.def === me && m.phase === 'live'; if (store.records.games > 2) { this.coach = 9; hud.tip(''); return; }
    if (bat && this.coach === 0) { hud.tip(`Slide your sight onto the red dot with ${K('WASD', 'the stick')}. It stays where you leave it. Hit ${K('K', 'Swing')} as the ring closes.`); if (m.live || m.pitches > 5) this.coach = 1; } else if (bat && this.coach === 1 && m.pitches > 5) { hud.tip(`${K('L', 'Power')} swings for the fence. It needs better timing.`); if (m.pitches > 8) this.coach = 2; }
    else if (pit && m.pitches < 400 && this.coach < 4) { hud.tip(`Move the yellow cross, then pick a pitch. Let go in the yellow zone for a perfect one.`); this.hold ||= 0; if (m.phase === 'windup') this.pitTips++; if (this.pitTips > 120) this.coach = 4; } else if (fld && (this.coach === 4 || m.fungo) && m.live?.kind === 'hit') { hud.tip(`Your player chases without help. Once you have the ball, ${K('SPACE', 'Smart throw')} throws to the best base.`); if (m.live.throwTo >= 0) this.coach = 5; } else hud.tip('');
    if (this.coach >= 5) hud.tip('');
  }
  private pitTips = 0; private stale = false;

  private finish() {
    const m = this.match, me = this.players[0], [a, h] = m.board.score, won = this.players.length === 1 && m.board.score[me] > m.board.score[1 - me]; let note = '';
    if (this.start!.kind === 'season') { store.season = recordGame(store.season!, m.board.score[me], m.board.score[1 - me]); const s = store.season; if (s.stage === 'done') { if (s.champion === s.team) { note = 'The Dented Kettle is yours.'; store.records.cups++; } else note = 'The tour is over.'; } else if (s.stage === 'final') note = 'You made the final.'; }
    if (m.o.mode === 'game') { store.records.games++; if (won) store.records.wins++; } if (m.o.mode === 'derby') { const best = Math.max(...this.players.map((s) => m.teams[s].derby)); if (best > store.records.derby) { store.records.derby = best; note = `New record: ${best} homers.`; } else note = `Record to beat: ${store.records.derby}.`; }
    save(); void a; void h; hud.root.hidden = true; sound.music('final'); this.menus.showFinal(m, note);
  }
}

async function boot() {
  await Promise.all([document.fonts.load('40px "Rowdy Block"'), document.fonts.load('40px "Rowdy Gothic"')]).catch(() => {});
  try { const g = new Game(); if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { rowdy: { game: g, input, sound, store, emptyPad } }); }
  catch (e) { console.error(e); ui.innerHTML = '<p class="fail">Rowdyball needs WebGL. Try turning on hardware acceleration, or open it in another browser.</p>'; }
}
void boot();
