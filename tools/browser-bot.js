/* Paste into a page opened with ?debug. Plays through real keyboard events, reading the match only to decide what to press. Set window.botOut(type, code) first to send the presses somewhere else, such as touch or a gamepad. */
(() => {
  const R = window.rowdy, held = new Set(), ev = (t, c) => (window.botOut ? window.botOut(t, c) : window.dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true })));
  const key = (c, on) => { if (on && !held.has(c)) { held.add(c); ev('keydown', c); } else if (!on && held.has(c)) { held.delete(c); ev('keyup', c); } };
  const rel = []; const tap = (c) => { ev('keydown', c); rel.push([c, 3]); };
  const SETS = { solo: { l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS', s: 'KeyK', e: 'KeyL', n: 'KeyI', w: 'KeyJ' }, p1: { l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS', s: 'KeyG', e: 'KeyH', n: 'KeyT', w: 'KeyF' }, p2: { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown', s: 'KeyK', e: 'KeyL', n: 'KeyI', w: 'KeyJ' } };
  const st = { presses: 0, swings: 0, lastPitch: null, plan: 0, thrown: -1, log: [], stop: false, sloppy: 40, power: 0.35 }; window.bot = st;
  const step = () => {
    if (st.stop) { for (const c of [...held]) key(c, false); R.game.onTick = null; return; } for (let i = rel.length; i--; ) if (--rel[i][1] <= 0) { ev('keyup', rel[i][0]); rel.splice(i, 1); } const g = R.game, m = g.match; if (g.attract || g.paused || g.menus.screen !== 'none') return;
    for (const s of g.players) {
      const K = g.players.length === 1 ? SETS.solo : g.players[0] === s ? SETS.p1 : SETS.p2, dir = (x, y) => { key(K.l, x < -0.35); key(K.r, x > 0.35); key(K.d, y < -0.35); key(K.u, y > 0.35); };
      if (m.phase === 'pitch' && s === m.bat) { const p = m.pitch; if (st.lastPitch !== p) { st.lastPitch = p; st.kind = Math.random() < st.power || m.o.mode === 'derby' ? 'e' : 's'; const bad = Math.abs(p.target.x) > 0.42 || Math.abs(p.target.y - 0.92) > 0.5; st.at = bad && Math.random() < 0.7 && m.o.mode !== 'derby' ? 999 : p.T - (st.kind === 'e' ? 7 : 5) + ((Math.random() + Math.random() - 1) * st.sloppy * 60) / 1000; st.done = false; }
        if (p.t > p.T * 0.3) dir((p.target.x - m.aim.x) * 9, (p.target.y - m.aim.y) * 9); if (!st.done && p.t >= st.at) { st.done = true; st.swings++; tap(K[st.kind]); } }
      else if ((m.phase === 'ready' || m.phase === 'windup') && s === m.def && m.o.mode !== 'derby') { if (m.phase === 'ready') { if (m.pt === 0 || !st.plan) st.plan = 34 + Math.random() * 20; st.px = st.px ?? 0.2; dir((st.px - m.pitchAim.x) * 6, 0); if (m.pt > st.plan && m.pt < 400) { st.btn = K[['s', 'e', 'w', 'n'][Math.floor(Math.random() * 4)]]; key(st.btn, true); st.px = (Math.random() - 0.5) * 0.7; } } else if (m.pt >= 32 && st.btn) { key(st.btn, false); st.btn = null; } }
      else if (m.phase === 'live' && s === m.def && m.o.mode !== 'derby') { dir(0, 0); if (st.btn) { key(st.btn, false); st.btn = null; } if (m.holder >= 0 && !m.pend && st.thrown !== m.holder * 1e4 + m.live.t - m.holdT) { const f = m.runners.filter((r) => r.state === 'run' && r.goal !== r.p).sort((a, b) => a.p - b.p)[0]; if (f && m.holdT > 3) { st.thrown = m.holder * 1e4 + m.live.t - m.holdT; tap(K[['s', 'e', 'n', 'w'][f.goal % 4]]); } } }
      else if (s === m.bat && m.phase !== 'pitch') dir(0, 0);
    }
  }; R.game.onTick = step; return 'bot on';
})();
