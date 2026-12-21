import { PARKS, parkById } from '../sim/parks';
import { PITCH_INFO, teamById, TEAMS } from '../sim/teams';
import { DIFFICULTY_NAMES, type Difficulty, type Team } from '../sim/types';
import type { Match } from '../sim/match';
import { newSeason, nextGame, standings } from '../season';
import { save, store } from '../save';
import { ballFace, emblem, logo } from './art';

export type Start =
  | { kind: 'quick' | 'duo'; away: string; home: string; me: 0 | 1; park: string; innings: number; difficulty: Difficulty }
  | { kind: 'derby'; away: string; home: string; duo: boolean; park: string; difficulty: Difficulty }
  | { kind: 'practice'; drill: 'bat' | 'pitch' | 'field'; team: string; park: string; difficulty: Difficulty } | { kind: 'season' };
export interface Hooks { start(s: Start): void; resume(): void; restart(): void; quit(): void; sound(n: string): void; settings(): void; bullpen(): boolean; canBullpen(): boolean; again(): void }
type Screen = 'title' | 'setup' | 'practice' | 'season' | 'howto' | 'settings' | 'pause' | 'final' | 'roster' | 'none';

export class Menus {
  root: HTMLElement; screen: Screen = 'none'; private mode: 'quick' | 'duo' | 'derby' = 'quick'; private batFirst = true; private derbyDuo = false; private stack: Screen[] = []; private rosterOf = ''; private final: { m: Match; note: string } | null = null; private confirmReset = false; private tourTeam = store.last.team; private howTab = 0;
  constructor(parent: HTMLElement, private h: Hooks) {
    this.root = document.createElement('div'); this.root.id = 'menu'; parent.append(this.root);
    this.root.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (b) { this.h.sound(b.dataset.big ? 'pick' : 'ui'); this.act(b.dataset.do!, b.dataset.v ?? ''); } });
    this.root.addEventListener('input', (e) => { const i = e.target as HTMLInputElement; if (i.type === 'range') { (store.settings as unknown as Record<string, number>)[i.name] = +i.value / 100; save(); this.h.settings(); } }); this.root.addEventListener('change', (e) => { if ((e.target as HTMLInputElement).type === 'range') this.h.sound('mitt'); });
  }
  open(s: Screen, push = false) { if (push && this.screen !== 'none') this.stack.push(this.screen); else if (!push) this.stack = []; this.show(s); }
  private show(s: Screen) { this.screen = s; this.confirmReset = false; this.draw(); }
  close() { this.screen = 'none'; this.stack = []; this.root.innerHTML = ''; this.root.className = ''; }
  back() { const p = this.stack.pop(); if (p) this.show(p); else if (this.screen === 'pause') this.h.resume(); else if (this.screen !== 'title' && this.screen !== 'final') this.show('title'); else if (this.screen === 'final') this.h.quit(); }
  showFinal(m: Match, note: string) { this.final = { m, note }; this.open('final'); }

  private act(a: string, v: string) {
    const L = store.last, cyc = (id: string, d: number, not?: string) => { let i = TEAMS.findIndex((t) => t.id === id); do i = (i + d + 8) % 8; while (TEAMS[i].id === not); return TEAMS[i].id; };
    switch (a) {
      case 'go': this.open(v as Screen, true); return;
      case 'mode': this.mode = v as 'quick'; if (v === 'derby') this.derbyDuo = false; this.open('setup', true); return;
      case 'back': this.back(); return;
      case 'team': L.team = cyc(L.team, +v, L.rival); break; case 'rival': L.rival = cyc(L.rival, +v, L.team); break;
      case 'park': L.park = v; break; case 'inn': L.innings = +v; break; case 'dif': L.difficulty = +v as Difficulty; break; case 'first': this.batFirst = v === '1'; break; case 'dduo': this.derbyDuo = v === '1'; break;
      case 'random': { const p = () => TEAMS[Math.floor(Math.random() * 8)].id; L.team = p(); do L.rival = p(); while (L.rival === L.team); L.park = PARKS[Math.floor(Math.random() * 5)].id; break; }
      case 'play': save(); if (this.mode === 'derby') this.h.start({ kind: 'derby', away: L.team, home: L.rival, duo: this.derbyDuo, park: L.park, difficulty: L.difficulty }); else { const me = this.batFirst ? 0 : 1; this.h.start({ kind: this.mode, away: me ? L.rival : L.team, home: me ? L.team : L.rival, me, park: L.park, innings: L.innings, difficulty: this.mode === 'duo' ? 1 : L.difficulty }); } return;
      case 'drill': save(); this.h.start({ kind: 'practice', drill: v as 'bat', team: L.team, park: L.park, difficulty: L.difficulty }); return;
      case 'roster': this.rosterOf = v; this.open('roster', true); return;
      case 'tteam': this.tourTeam = cyc(this.tourTeam, +v); break;
      case 'newtour': store.season = newSeason(this.tourTeam, L.difficulty, L.innings, Math.floor(Math.random() * 1e9)); save(); break;
      case 'tourgame': this.h.start({ kind: 'season' }); return; case 'droptour': if (!this.confirmReset && store.season?.stage !== 'done') { this.confirmReset = true; this.draw(true); return; } store.season = null; save(); break;
      case 'tab': this.howTab = +v; break;
      case 'tog': { const s = store.settings as unknown as Record<string, boolean>; s[v] = !s[v]; save(); this.h.settings(); break; } case 'qual': store.settings.quality = +v as 0; save(); this.h.settings(); break;
      case 'resume': this.h.resume(); return; case 'restart': this.h.restart(); return; case 'quit': this.h.quit(); return; case 'again': this.h.again(); return; case 'bullpen': this.h.bullpen(); this.h.resume(); return;
    }
    this.draw(true);
  }

  private teamCard(t: Team, act: string, head: string) {
    const bar = (n: string, v: number) => `<span class="rb"><em>${n}</em><i style="--v:${v}"></i></span>`, r = t.ratings;
    return `<section class="team" style="--c:${t.c1};--c2:${t.c2}"><h3>${head}</h3><div class="tpick"><button class="arrow l" data-do="${act}" data-v="-1" aria-label="Previous team"></button>${emblem(t, 92)}<button class="arrow r" data-do="${act}" data-v="1" aria-label="Next team"></button></div><h2><small>${t.city}</small>${t.name}</h2><p class="motto">${t.motto}</p><div class="rbs">${bar('Bats', r.bat)}${bar('Power', r.pow)}${bar('Legs', r.run)}${bar('Gloves', r.field)}${bar('Arm', r.pitch)}</div><button class="link" data-do="roster" data-v="${t.id}">See the roster</button></section>`;
  }
  private seg(act: string, opts: [string | number, string][], cur: string | number) { return `<div class="seg">${opts.map(([v, n]) => `<button data-do="${act}" data-v="${v}" aria-pressed="${v === cur}">${n}</button>`).join('')}</div>`; }
  private parks() { return `<div class="parks">${PARKS.map((p) => `<button data-do="park" data-v="${p.id}" aria-pressed="${p.id === store.last.park}" style="--a:${p.ink.sky2};--b:${p.ink.turf};--k:${p.ink.ink}">${this.parkMap(p.id)}<b>${p.name}</b></button>`).join('')}</div><p class="quirk"><b>${parkById(store.last.park).quirk}.</b> ${parkById(store.last.park).blurb}</p>`; }
  private parkMap(id: string) { const p = parkById(id), P = (d: number, r: number) => `${(Math.sin((d * Math.PI) / 180) * r).toFixed(1)} ${(-Math.cos((d * Math.PI) / 180) * r).toFixed(1)}`; return `<svg viewBox="-92 -126 184 132"><path class="f" d="M0 4L${p.fence.map((f) => P(f[0], f[1])).join('L')}z"/><path class="d" d="M0 0L-17-17 0-34 17-17z"/>${p.quirks.map((q) => (q.kind === 'belt' ? `<rect class="q" x="${q.x - q.hw}" y="${-q.z - q.hd}" width="${q.hw * 2}" height="${q.hd * 2}"/>` : `<circle class="q" cx="${q.x}" cy="${-q.z}" r="${Math.max(4, q.r)}"/>`)).join('')}</svg>`; }
  private diff() { return this.seg('dif', DIFFICULTY_NAMES.map((n, i) => [i, n]), store.last.difficulty); }
  private bar(title: string, extra = '') { return `<header class="bar"><button class="backbtn" data-do="back">Back</button><h1>${title}</h1>${extra}</header>`; }

  private draw(keep = false) {
    const L = store.last, f = keep ? (document.activeElement as HTMLElement)?.dataset : null, old = this.root.querySelector('.scroll')?.scrollTop ?? 0; let h = '';
    switch (this.screen) {
      case 'title': { const s = store.season, sub = s ? (s.stage === 'done' ? 'Tour finished' : `Continue, ${teamById(s.team).name}`) : 'Seven games and a final';
        const it = (d: string, v: string, n: string, m: string, big = '') => `<button class="item${big}" data-big="1" data-do="${d}" data-v="${v}"><b>${n}</b><span>${m}</span></button>`;
        h = `<div class="poster">${logo()}<nav>${it('mode', 'quick', 'Play ball', 'You against the machine', ' lead')}${it('mode', 'duo', 'Two rowdies', 'Two players, one couch')}${it('mode', 'derby', 'Fence party', 'Home run contest')}${it('go', 'season', 'Barnstorm tour', sub)}${it('go', 'practice', 'The cage', 'Practice bat, arm or glove')}</nav><div class="row"><button class="small" data-do="go" data-v="howto">How to play</button><button class="small" data-do="go" data-v="settings">Settings</button></div></div>`; break; }
      case 'setup': { const duo = this.mode === 'duo', d = this.mode === 'derby'; h = `${this.bar(d ? 'Fence party' : duo ? 'Two rowdies' : 'Play ball', '<button class="small" data-do="random">Surprise me</button>')}<div class="scroll"><div class="versus">${this.teamCard(teamById(L.team), 'team', duo ? 'Player 1' : 'You')}<div class="vs">vs</div>${this.teamCard(teamById(L.rival), 'rival', duo || (d && this.derbyDuo) ? 'Player 2' : 'Them')}</div>${this.parks()}<div class="opts">${d ? `<label>Rival ${this.seg('dduo', [['0', 'Computer'], ['1', 'Friend']], this.derbyDuo ? '1' : '0')}</label>` : `<label>Innings ${this.seg('inn', [[3, '3'], [6, '6'], [9, '9']], L.innings)}</label><label>${duo ? 'Player 1 bats' : 'You bat'} ${this.seg('first', [['1', 'First'], ['0', 'Last']], this.batFirst ? '1' : '0')}</label>`}${duo ? '' : `<label>Trouble ${this.diff()}</label>`}</div>${duo || (d && this.derbyDuo) ? '<p class="note">Two gamepads work best. One gamepad goes to player 2. With no gamepads, both of you share the keyboard: player 1 uses WASD, T F G H, E, Q and left Shift. Player 2 uses the arrows, I J K L, O, U and right Shift.</p>' : ''}</div><footer><button class="cta" data-big="1" data-do="play">Play</button></footer>`; break; }
      case 'practice': h = `${this.bar('The cage')}<div class="scroll"><div class="drills">${[['bat', 'Hitting', 'Endless pitches. Watch the ring close on the red dot, then swing.'], ['pitch', 'Pitching', 'Work on every pitch against real batters. Nobody keeps score.'], ['field', 'Fielding', 'Balls in play, runners on, throw to the right base.']].map(([v, n, d]) => `<button class="drill" data-big="1" data-do="drill" data-v="${v}"><b>${n}</b><span>${d}</span></button>`).join('')}</div><div class="opts"><label>Trouble ${this.diff()}</label></div>${this.parks()}</div>`; break;
      case 'season': h = this.tour(); break;
      case 'howto': h = this.howto(); break;
      case 'settings': { const s = store.settings, sl = (n: string, k: 'music' | 'sfx' | 'voice') => `<label class="sl"><span>${n}</span><input type="range" name="${k}" min="0" max="100" value="${Math.round(s[k] * 100)}"></label>`, tg = (n: string, k: string, v: boolean, d: string) => `<button class="tog" data-do="tog" data-v="${k}" role="switch" aria-checked="${v}"><i></i><b>${n}</b><span>${d}</span></button>`;
        h = `${this.bar('Settings')}<div class="scroll"><div class="sets">${sl('Music', 'music')}${sl('Sounds', 'sfx')}${sl('Announcer', 'voice')}${tg('Reduced motion', 'reduced', s.reduced, 'No shake, freeze frames or slow motion, calmer cameras')}${tg('Control hints', 'hints', s.hints, 'Show the buttons while you play')}${tg('Mercy rule', 'mercy', s.mercy, 'Stop the game at a 15 run lead')}<label class="sl"><span>Graphics</span>${this.seg('qual', [[3, 'Auto'], [0, 'Low'], [1, 'Medium'], [2, 'High']], s.quality)}</label></div></div>`; break; }
      case 'pause': h = `<div class="panel"><svg class="face" viewBox="-60 -60 120 120">${ballFace(50)}</svg><h1>Timeout</h1><button class="cta" data-do="resume">Resume</button>${this.h.canBullpen() ? '<button class="small" data-do="bullpen">Bring in the reliever</button>' : ''}<button class="small" data-do="go" data-v="howto">How to play</button><button class="small" data-do="go" data-v="settings">Settings</button><button class="small" data-do="restart">Start over</button><button class="small" data-do="quit">Quit to title</button></div>`; break;
      case 'final': h = this.box(); break; case 'roster': h = this.roster(teamById(this.rosterOf)); break; default: break;
    }
    this.root.className = 's-' + this.screen; this.root.innerHTML = h; const sc = this.root.querySelector('.scroll'); if (sc && keep) sc.scrollTop = old;
    let t: HTMLElement | null = null; if (f?.do) t = [...this.root.querySelectorAll<HTMLElement>('[data-do]')].find((e) => e.dataset.do === f.do && e.dataset.v === f.v) ?? null; (t ?? ['.lead', '.cta', '.drill', '.panel button', '.bar button'].map((q) => this.root.querySelector<HTMLElement>(q)).find(Boolean))?.focus({ preventScroll: true });
  }

  private tour() {
    const s = store.season; if (!s) return `${this.bar('Barnstorm tour')}<div class="scroll"><p class="lede">Eight clubs, one bus, no brakes. Play each rival once. The top two meet for the Dented Kettle.</p><div class="versus one">${this.teamCard(teamById(this.tourTeam), 'tteam', 'Your club')}</div><div class="opts"><label>Innings ${this.seg('inn', [[3, '3'], [6, '6'], [9, '9']], store.last.innings)}</label><label>Trouble ${this.diff()}</label></div></div><footer><button class="cta" data-big="1" data-do="newtour">Get on the bus</button></footer>`;
    const n = nextGame(s), st = standings(s), won = s.champion === s.team; const head = n ? `<div class="next"><small>${n.title}, ${parkById(n.park).name}</small><div>${emblem(teamById(s.team), 70)}<b>${n.home ? 'hosts' : 'at'}</b>${emblem(teamById(n.opp), 70)}</div><p>${teamById(n.opp).city} ${teamById(n.opp).name}. ${teamById(n.opp).blurb}</p></div>` : `<div class="next"><small>Tour over</small><div>${emblem(teamById(s.champion!), 90)}</div><p>${won ? 'You won the Dented Kettle. It leaks. It is yours.' : `The ${teamById(s.champion!).name} took the Dented Kettle home.`}</p></div>`;
    return `${this.bar('Barnstorm tour')}<div class="scroll"><div class="tourgrid">${head}<table><thead><tr><th>Club</th><th>W</th><th>L</th><th>Runs</th></tr></thead><tbody>${st.map((r, i) => `<tr class="${r.id === s.team ? 'me' : ''}${i === 1 ? ' cut' : ''}"><td>${emblem(teamById(r.id), 22)}${teamById(r.id).name}</td><td>${r.w}</td><td>${r.l}</td><td>${r.rf}-${r.ra}</td></tr>`).join('')}</tbody></table></div>${s.results.length ? `<p class="res">${s.results.map((r) => `<span class="${r.us > r.them ? 'w' : 'l'}">${r.us > r.them ? 'W' : 'L'} ${r.us}-${r.them} ${teamById(r.opp).abbr}</span>`).join('')}</p>` : ''}</div><footer>${n ? '<button class="cta" data-big="1" data-do="tourgame">Play the next game</button>' : ''}<button class="small" data-do="droptour">${s.stage === 'done' ? 'Start a new tour' : this.confirmReset ? 'Really? Tap again to scrap it' : 'Scrap this tour'}</button></footer>`;
  }

  private howto() {
    const K = (s: string) => `<kbd>${s}</kbd>`, dia = (n: string, w: string, e: string, s: string, l: [string, string, string, string] = ['I', 'J', 'L', 'K']) => `<div class="dia"><span>${K(l[0])}${n}</span><span>${K(l[1])}${w}</span><span>${K(l[2])}${e}</span><span>${K(l[3])}${s}</span></div>`;
    const tabs = ['Hit', 'Pitch', 'Field', 'Run', 'Mischief']; const T = [
      `<div class="two"><div><p>A red dot shows where the pitch will cross. A red ring closes in on it.</p><ol><li>Hold a direction to move your round sight onto the dot.</li><li>Swing just before the ring touches the dot.</li></ol><p>Early swings pull the ball. Late swings push it the other way. Aim a hair under the dot for a fly ball, over it for a grounder.</p><p>Hold bunt before the pitch arrives to lay one down. Duck gets you out of the way of a brushback.</p></div>${dia('Call it', 'Bunt', 'Power', 'Swing')}</div><p class="keys">${K('Space')} also swings. ${K('E')} sends a runner to steal. ${K('Q')} ducks.</p>`,
      `<div class="two"><div><p>Move the yellow cross, then press one of four pitches. Every pitcher carries a different set.</p><p>Keep the button down and let go when the marker is in the bright zone for a painted pitch. Hold too long and it floats over the middle.</p><p>Brushback rattles a batter who ducks. If you hit him he takes first, you lose Mischief, and every second one gets your pitcher thrown out.</p></div>${dia('Pitch 4', 'Pitch 3', 'Pitch 2', 'Heater')}</div><p class="keys">${Object.values(PITCH_INFO).map((p) => `<b>${p.name}</b> ${p.desc.toLowerCase()}.`).join(' ')} ${K('E')} throws a brushback. ${K('Q')} throws to a base.</p>`,
      `<div class="two"><div><p>Your closest player runs to the ball without help. Steer to take over, or press ${K('Q')} to switch.</p><p>The four buttons are the four bases. Press one before the catch and the throw goes as soon as it lands in the glove.</p><p>${K('Space')} dives for low balls, leaps for high ones and climbs the wall to steal home runs. Next to a runner, with the ball elsewhere, it trips him.</p></div>${dia('2nd', '3rd', '1st', 'Home')}</div>`,
      `<div class="two"><div><p>Runners make safe choices alone. Press a base to send the nearest runner there, or back there.</p><p>${K('E')} sends everybody. ${K('Q')} calls everybody back.</p><p>Hold ${K('Shift')} to sprint. If a fielder with the ball is in the way, a sprinting runner lowers a shoulder. Win and the ball pops loose. Lose and you are out. Brawn decides it.</p></div>${dia('To 2nd', 'To 3rd', 'To 1st', 'To home')}</div>`,
      `<p><b>Mischief</b> is the striped bar under your score. Hits, outs, dives and nerve fill it. Hold ${K('Shift')} to spend it: a Wallop swing, a Nasty pitch, a sprint, a cannon throw or a shoulder charge.</p><p><b>Racket</b> is the four lamps below. Every loud play lights one, and a loud play by the other side puts one out. Light all four and you start a <b>Ruckus</b>: Mischief never runs dry, bats get bigger and pitches get meaner. It lasts until the other side makes two loud plays of its own.</p><p><b>Call it</b> before a pitch to point at the fence. Get a hit and collect. Make an out and pay.</p><p class="keys">Gamepad: A B X Y are the four bases, RT is Shift, RB is ${K('E')}, LB is ${K('Q')}. ${K('Esc')} pauses. On a phone, use the stick and the labeled buttons.</p>`];
    return `${this.bar('How to play')}<div class="scroll"><div class="tabs">${this.seg('tab', tabs.map((t, i) => [i, t]), this.howTab)}</div><div class="how">${T[this.howTab]}</div></div>`;
  }
  private roster(t: Team) { const row = (p: Team['lineup'][0], i: string) => `<tr><td>${i}</td><td>${p.name}</td><td>${p.pos}</td>${[p.con, p.pow, p.spd, p.glv, p.arm, p.brn].map((v) => `<td class="n" style="--v:${v}">${v}</td>`).join('')}</tr>`, pit = [t.lineup.find((p) => p.pos === 'P')!, t.reliever]; return `${this.bar(`${t.city} ${t.name}`)}<div class="scroll"><p class="lede">${t.blurb}</p><table class="ros"><thead><tr><th></th><th>Batting order</th><th>Pos</th><th>Con</th><th>Pow</th><th>Spd</th><th>Glv</th><th>Arm</th><th>Brn</th></tr></thead><tbody>${t.lineup.map((p, i) => row(p, String(i + 1))).join('')}</tbody></table><table class="ros"><thead><tr><th>Pitcher</th><th>Heat</th><th>Junk</th><th>Ctl</th><th>Throws</th></tr></thead><tbody>${pit.map((p, i) => `<tr><td>${p.name}${i ? ' (relief)' : ''}</td><td class="n" style="--v:${p.heat}">${p.heat}</td><td class="n" style="--v:${p.junk}">${p.junk}</td><td class="n" style="--v:${p.ctl}">${p.ctl}</td><td>${p.pitches.map((q) => PITCH_INFO[q].name).join(', ')}</td></tr>`).join('')}</tbody></table></div>`; }
  private box() {
    const { m, note } = this.final!, derby = m.o.mode === 'derby', b = m.board, w = b.score[0] > b.score[1] ? 0 : 1, T = m.teams; const n = Math.max(b.innings, b.line[0].length), show = Math.max(0, n - 9);
    const line = derby ? `<table class="ls"><thead><tr><th></th><th>Homers</th><th>Longest</th></tr></thead><tbody>${T.map((t) => `<tr><td>${emblem(t.team, 26)}${t.team.name}</td><td class="r">${t.derby}</td><td>${t.longest} ft</td></tr>`).join('')}</tbody></table>` : `<table class="ls"><thead><tr><th></th>${Array.from({ length: n - show }, (_, i) => `<th>${i + show + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th></tr></thead><tbody>${T.map((t, s) => `<tr><td>${emblem(t.team, 26)}${t.team.abbr}</td>${Array.from({ length: n - show }, (_, i) => `<td>${b.line[s][i + show] ?? 'x'}</td>`).join('')}<td class="r">${b.score[s]}</td><td>${t.hits}</td><td>${t.errors}</td></tr>`).join('')}</tbody></table>`;
    const best = derby ? '' : (() => { const all = T.flatMap((t, s) => t.stats.map((q, i) => ({ q, p: t.team.lineup[i], s, v: q.hr * 4 + q.h * 1.5 + q.rbi * 1.5 + q.r + (s === w ? 1 : 0) }))).sort((x, y) => y.v - x.v)[0]; return `<p class="mvp"><small>Rowdiest player</small><b>${all.p.name}</b> ${all.q.h} for ${all.q.ab}${all.q.hr ? `, ${all.q.hr} homer${all.q.hr > 1 ? 's' : ''}` : ''}, ${all.q.rbi} driven in</p>`; })();
    const cmp = derby ? '' : `<div class="cmp">${([['Home runs', 'hr'], ['Strikeouts', 'ks'], ['Steals', 'steals'], ['Collisions won', 'bashes']] as const).map(([l, k]) => `<div><b>${T[0][k]}</b><span>${l}</span><b>${T[1][k]}</b></div>`).join('')}</div>`;
    return `<div class="panel wide"><small class="over">${derby ? 'Fence party over' : b.walkoff ? 'Walk-off' : 'Final'}</small><h1>${T[w].team.name} win</h1>${note ? `<p class="note">${note}</p>` : ''}${line}${best}${cmp}<div class="row"><button class="cta" data-big="1" data-do="again">${this.isTour ? 'On with the tour' : 'Rematch'}</button><button class="small" data-do="quit">Title screen</button></div></div>`;
  }
  isTour = false;

  /** Arrow keys and gamepads move to the nearest control in that direction. */
  move(dx: number, dy: number) {
    const all = [...this.root.querySelectorAll<HTMLElement>('button, input')].filter((e) => e.offsetParent), cur = document.activeElement as HTMLElement; if (!all.length) return; if (!all.includes(cur)) { all[0].focus(); return; }
    if (dx && cur instanceof HTMLInputElement) { cur.value = String(+cur.value + dx * 10); cur.dispatchEvent(new Event('input', { bubbles: true })); return; }
    const a = cur.getBoundingClientRect(); let best: HTMLElement | null = null, bv = 1e9;
    for (const e of all) { if (e === cur) continue; const b = e.getBoundingClientRect(), along = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : dy > 0 ? b.top - a.bottom : a.top - b.bottom; if (along < -8) continue; const off = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) * 4 + Math.abs(b.top + b.height / 2 - a.top - a.height / 2) * 0.5 : Math.max(0, b.left - a.right, a.left - b.right) * 1.5 + Math.abs(b.left + b.width / 2 - a.left - a.width / 2) * 0.3; const v = Math.max(0, along) + off; if (v < bv) { bv = v; best = e; } }
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest' }); this.h.sound('ui'); }
  }
  click() { const e = document.activeElement as HTMLElement; if (e && this.root.contains(e)) e.click(); }
}
