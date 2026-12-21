/** Every sound in the game is synthesized here at run time. No samples. */
import { SONGS, type Song } from './songs';

export class Sound {
  ctx: AudioContext | null = null; vol = { music: 0.55, sfx: 0.8, voice: 0.6 };
  private out!: GainNode; private bus = {} as Record<'music' | 'sfx' | 'voice' | 'crowd', GainNode>; private noise!: AudioBuffer; private crowdF!: BiquadFilterNode; private crowdG!: GainNode;
  private song: Song | null = null; private next = 0; private step = 0; private pluck = new Map<number, AudioBuffer>(); hype = 0; private lastVoice = 0; private last: Record<string, number> = {};

  /** Browsers only allow sound after a gesture, so this is called from the first one. */
  start(ctx?: AudioContext) {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try { this.ctx = ctx ?? new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const c = this.ctx, lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 8; lim.attack.value = 0.002; lim.release.value = 0.12; this.out = c.createGain(); this.out.gain.value = 0.8; this.out.connect(lim).connect(c.destination);
    for (const k of ['music', 'sfx', 'voice', 'crowd'] as const) { this.bus[k] = c.createGain(); this.bus[k].connect(this.out); }
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.6 + w * 0.4; d[i] = w * 0.5 + b * 0.8; }
    const cr = c.createBufferSource(); cr.buffer = this.noise; cr.loop = true; cr.playbackRate.value = 0.6; this.crowdF = c.createBiquadFilter(); this.crowdF.type = 'bandpass'; this.crowdF.frequency.value = 480; this.crowdF.Q.value = 0.6; this.crowdG = c.createGain(); this.crowdG.gain.value = 0; cr.connect(this.crowdF).connect(this.crowdG).connect(this.bus.crowd); cr.start();
    this.setVolumes();
  }
  setVolumes() { if (!this.ctx) return; this.bus.music.gain.value = this.vol.music * 0.5; this.bus.sfx.gain.value = this.vol.sfx; this.bus.voice.gain.value = this.vol.voice; this.bus.crowd.gain.value = this.vol.sfx * 0.55; }
  suspend(on: boolean) { if (!this.ctx) return; if (on) void this.ctx.suspend(); else void this.ctx.resume(); }

  // ---------------------------------------------------------------- building blocks
  private env(t: number, a: number, peak: number, d: number, to: AudioNode) { const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(to); return g; }
  tone(f: number, d: number, o: { type?: OscillatorType; to?: number; v?: number; at?: number; a?: number; bus?: AudioNode; lp?: number } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + (o.at ?? 0), s = c.createOscillator(); s.type = o.type ?? 'square'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + d);
    const g = this.env(t, o.a ?? 0.004, o.v ?? 0.2, d, o.bus ?? this.bus.sfx); if (o.lp) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = o.lp; s.connect(l).connect(g); } else s.connect(g); s.start(t); s.stop(t + d + 0.1);
  }
  hiss(d: number, o: { f?: number; to?: number; q?: number; v?: number; at?: number; type?: BiquadFilterType; a?: number; bus?: AudioNode } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + (o.at ?? 0), s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const l = c.createBiquadFilter(); l.type = o.type ?? 'bandpass'; l.frequency.setValueAtTime(o.f ?? 1000, t); if (o.to) l.frequency.exponentialRampToValueAtTime(o.to, t + d); l.Q.value = o.q ?? 1;
    s.connect(l).connect(this.env(t, o.a ?? 0.003, o.v ?? 0.3, d, o.bus ?? this.bus.sfx)); s.start(t, Math.random()); s.stop(t + d + 0.1);
  }

  play(name: string, q = 0.5) {
    if (!this.ctx) return; const now = this.ctx.currentTime; if (now - (this.last[name] ?? -1) < 0.045) return; this.last[name] = now;
    const T = this.tone.bind(this), H = this.hiss.bind(this);
    switch (name) {
      case 'crack': H(0.05, { f: 2600, q: 0.7, v: 0.5 + q * 0.6 }); T(760 + q * 260, 0.07, { type: 'triangle', to: 260, v: 0.5 }); T(170, 0.16 + q * 0.12, { type: 'sine', to: 48, v: 0.4 + q * 0.5 }); if (q > 0.7) { H(0.4, { f: 5200, to: 700, q: 0.5, v: 0.3 }); T(90, 0.5, { type: 'sine', to: 30, v: 0.7 }); } break;
      case 'tick': H(0.03, { f: 3400, v: 0.4 }); T(900, 0.04, { type: 'triangle', to: 500, v: 0.3 }); break;
      case 'swing': H(0.16, { f: 500, to: 2200, q: 1.5, v: 0.28, a: 0.04 }); break;
      case 'wallop': H(0.24, { f: 300, to: 3000, q: 1.2, v: 0.5, a: 0.05 }); T(120, 0.22, { type: 'sawtooth', to: 380, v: 0.12, lp: 900 }); break;
      case 'pitch': H(0.2, { f: 1500, to: 600, q: 2, v: 0.2, a: 0.02 }); break;
      case 'nasty': H(0.4, { f: 400, to: 2600, q: 3, v: 0.4 }); T(220, 0.35, { type: 'sawtooth', to: 70, v: 0.16, lp: 1200 }); break;
      case 'mitt': H(0.06, { f: 900, q: 0.8, v: 0.65 }); T(210, 0.08, { type: 'sine', to: 80, v: 0.55 }); break;
      case 'glove': H(0.05, { f: 700, q: 0.8, v: 0.4 }); T(260, 0.06, { type: 'sine', to: 120, v: 0.35 }); break;
      case 'throw': H(0.14, { f: 900, to: 1700, q: 1.5, v: 0.18, a: 0.02 }); break;
      case 'cannon': H(0.3, { f: 700, to: 2600, q: 1, v: 0.4 }); T(140, 0.2, { type: 'sine', to: 50, v: 0.5 }); break;
      case 'bounce': T(150, 0.05, { type: 'sine', to: 80, v: 0.12 + q * 0.2 }); break;
      case 'clang': for (const [f, v] of [[220, 0.2], [523, 0.16], [871, 0.12], [1390, 0.08]]) T(f, 0.7, { type: 'triangle', v }); H(0.05, { f: 3000, v: 0.4 }); break;
      case 'thunk': T(120, 0.12, { type: 'sine', to: 55, v: 0.6 }); H(0.07, { f: 500, v: 0.4 }); break;
      case 'bumper': T(990, 0.1, { v: 0.12 }); T(1480, 0.14, { v: 0.12, at: 0.06 }); T(1980, 0.2, { v: 0.1, at: 0.12 }); T(160, 0.1, { type: 'sine', to: 60, v: 0.5 }); break;
      case 'vent': H(0.7, { f: 2600, to: 900, q: 0.6, v: 0.55 }); T(70, 0.4, { type: 'sine', to: 160, v: 0.4 }); break;
      case 'splat': H(0.2, { f: 420, to: 160, q: 1.4, v: 0.8 }); T(110, 0.18, { type: 'sine', to: 45, v: 0.5 }); break;
      case 'bash': H(0.12, { f: 1200, to: 200, q: 0.5, v: 1 }); T(110, 0.3, { type: 'square', to: 36, v: 0.4, lp: 500 }); T(330, 0.45, { type: 'triangle', to: 980, v: 0.2, at: 0.09 }); T(1200, 0.5, { type: 'sine', to: 240, v: 0.14, at: 0.3 }); break;
      case 'trip': T(1100, 0.42, { type: 'sine', to: 190, v: 0.25 }); T(90, 0.15, { type: 'sine', to: 45, v: 0.6, at: 0.4 }); break;
      case 'dive': H(0.3, { f: 350, to: 900, q: 0.8, v: 0.35, a: 0.05 }); break;
      case 'leap': T(240, 0.2, { type: 'triangle', to: 620, v: 0.2 }); break;
      case 'fumble': T(420, 0.12, { type: 'triangle', to: 300, v: 0.3 }); T(300, 0.16, { type: 'triangle', to: 180, v: 0.3, at: 0.12 }); break;
      case 'strike': T(196, 0.12, { type: 'sawtooth', v: 0.22, lp: 1500 }); T(294, 0.16, { type: 'sawtooth', v: 0.22, lp: 1500, at: 0.07 }); break;
      case 'ball': T(247, 0.12, { type: 'triangle', v: 0.2 }); break;
      case 'out': T(330, 0.09, { type: 'sawtooth', v: 0.2, lp: 1800 }); T(220, 0.2, { type: 'sawtooth', v: 0.24, lp: 1500, at: 0.08 }); H(0.08, { f: 300, v: 0.5 }); break;
      case 'good': [392, 494, 587, 784].forEach((f, i) => T(f, 0.13, { type: 'sawtooth', v: 0.15, lp: 2400, at: i * 0.06 })); break;
      case 'bad': [330, 311, 294, 233].forEach((f, i) => T(f, 0.2, { type: 'sawtooth', v: 0.14, lp: 1100, at: i * 0.12 })); break;
      case 'homer': T(60, 0.9, { type: 'sine', to: 26, v: 0.9 }); H(0.9, { f: 2400, to: 180, q: 0.4, v: 0.7 }); [262, 330, 392, 523, 392, 523, 659, 784].forEach((f, i) => { T(f, 0.17, { type: 'sawtooth', v: 0.16, lp: 2600, at: 0.18 + i * 0.105 }); T(f / 2, 0.17, { type: 'square', v: 0.1, lp: 900, at: 0.18 + i * 0.105 }); }); break;
      case 'ruckus': for (let i = 0; i < 6; i++) T(300, 0.24, { type: 'sawtooth', to: 760, v: 0.15, lp: 2200, at: i * 0.2 }); H(1.3, { f: 700, to: 3800, q: 0.7, v: 0.3, a: 0.6 }); T(55, 1.2, { type: 'sawtooth', to: 110, v: 0.25, lp: 400 }); break;
      case 'hush': T(700, 0.7, { type: 'sine', to: 90, v: 0.25 }); H(0.5, { f: 5000, to: 2500, v: 0.2, q: 0.5 }); break;
      case 'taunt': [523, 659, 523, 784].forEach((f, i) => T(f, 0.08, { v: 0.09, at: i * 0.07 })); break;
      case 'ui': T(520, 0.04, { type: 'square', v: 0.07 }); break;
      case 'pick': T(392, 0.05, { v: 0.1 }); T(784, 0.1, { v: 0.1, at: 0.045 }); H(0.04, { f: 2000, v: 0.2 }); break;
      case 'windup': H(0.25, { f: 300, to: 700, q: 2, v: 0.08, a: 0.12 }); break;
      case 'bell': for (const f of [880, 1318, 1760]) T(f, 0.9, { type: 'triangle', v: 0.13 }); break;
    }
  }

  /** Crowd bed: calm murmur that swells with cheer. */
  crowd(level: number, cheer: number) {
    if (!this.ctx) return; const t = this.ctx.currentTime; this.crowdG.gain.setTargetAtTime(level * (0.05 + cheer * 0.62), t, cheer > 0.3 ? 0.07 : 0.4); this.crowdF.frequency.setTargetAtTime(430 + cheer * 720, t, 0.12);
  }

  /** The announcer is a man with a broken megaphone. He says every syllable, none of them clearly. */
  say(text: string, hype = 0.4) {
    if (!this.ctx || this.vol.voice <= 0) return; const c = this.ctx, now = c.currentTime; if (now < this.lastVoice) return;
    const syl = (text.toLowerCase().match(/[aeiouy]+[^aeiouy ]*/g) ?? []).slice(0, 14); if (!syl.length) return; const F: Record<string, [number, number]> = { a: [760, 1250], e: [530, 1850], i: [330, 2250], o: [480, 880], u: [340, 760], y: [320, 2100] };
    const src = c.createOscillator(); src.type = 'sawtooth'; const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 6; vg.gain.value = 4 + hype * 8; vib.connect(vg).connect(src.frequency);
    const f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(), hp = c.createBiquadFilter(), amp = c.createGain(), ws = c.createWaveShaper(), g = c.createGain(); f1.type = f2.type = 'bandpass'; f1.Q.value = 6; f2.Q.value = 9; hp.type = 'highpass'; hp.frequency.value = 420;
    const curve = new Float32Array(257); for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 3.2); ws.curve = curve; amp.gain.value = 0; g.gain.value = 0.15; src.connect(f1).connect(amp); src.connect(f2).connect(amp); amp.connect(ws).connect(hp).connect(g).connect(this.bus.voice);
    let t = now + 0.05; const d = 0.135 - hype * 0.02, base = 118 + hype * 60;
    syl.forEach((s, i) => { const v = F[s[0]] ?? F.a, u = i / Math.max(1, syl.length - 1), last = i === syl.length - 1, len = d * (last ? 2.4 + hype * 3 : 0.8 + s.length * 0.1), p = base * (1 + hype * 0.55 * Math.sin(u * Math.PI) + (i % 2 ? 0.05 : 0) - u * 0.12); src.frequency.setTargetAtTime(p, t, 0.02); if (last) src.frequency.setTargetAtTime(p * (hype > 0.6 ? 1.25 : 0.8), t + len * 0.3, 0.08); f1.frequency.setTargetAtTime(v[0], t, 0.015); f2.frequency.setTargetAtTime(v[1], t, 0.02); amp.gain.setTargetAtTime(2.2, t, 0.012); amp.gain.setTargetAtTime(0.02, t + len * 0.72, 0.018); if (s.length > 1) this.hiss(0.04, { f: 3000, v: 0.05, at: t + len * 0.8 - now, bus: this.bus.voice }); t += len; });
    src.start(now); vib.start(now); src.stop(t + 0.1); vib.stop(t + 0.1); this.lastVoice = t + 0.05;
  }

  // ---------------------------------------------------------------- band
  music(name: keyof typeof SONGS | null) { const s = name ? SONGS[name] : null; if (s === this.song) return; this.song = s; this.step = 0; if (this.ctx) this.next = this.ctx.currentTime + 0.08; }
  private string(m: number): AudioBuffer {
    let b = this.pluck.get(m); if (b) return b; const c = this.ctx!, f = 440 * Math.pow(2, (m - 69) / 12), n = Math.floor(c.sampleRate / f), len = Math.floor(c.sampleRate * 0.9); b = c.createBuffer(1, len, c.sampleRate); const d = b.getChannelData(0); let prev = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; prev = d[i] = (w + prev) / 2; } for (let i = n; i < len; i++) d[i] = (d[i - n] + d[Math.max(0, i - n - 1)]) * 0.4975; this.pluck.set(m, b); return b;
  }
  /** Call often. Schedules notes a little ahead of time. */
  tick() {
    const s = this.song, c = this.ctx; if (!s || !c || c.state !== 'running') return; if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05; const spb = 60 / s.bpm / 4, B = this.bus.music, hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
    while (this.next < c.currentTime + 0.14) {
      const i = this.step, at = this.next - c.currentTime + (i % 2 ? spb * s.swing : 0), bar = Math.floor(i / 16), k = i % 16, sec = s.order[Math.floor(bar / 4) % s.order.length], part = s.parts[sec], cb = bar % 4, drive = this.hype;
      if (part.kick[k] === 'x') { this.tone(120, 0.16, { type: 'sine', to: 42, v: 0.85, at, bus: B }); } if (part.snare[k] === 'x') { this.hiss(0.12, { f: 1900, q: 0.6, v: 0.5, at, bus: B }); this.tone(190, 0.08, { type: 'triangle', to: 120, v: 0.35, at, bus: B }); }
      if (part.hat[k] === 'x' || (drive > 0.5 && k % 2 === 0)) this.hiss(0.035, { f: 8200, q: 0.8, v: 0.16 + drive * 0.12, at, bus: B, type: 'highpass' });
      const bass = part.bass[cb][k]; if (bass !== null) this.tone(hz(s.root + bass), spb * 1.7, { type: 'sawtooth', v: 0.42, at, bus: B, lp: 420, a: 0.012 });
      const gt = part.pick[cb][k]; if (gt !== null) { const src = c.createBufferSource(), g = c.createGain(); src.buffer = this.string(s.root + 24 + gt); g.gain.value = 0.5; src.connect(g).connect(B); src.start(c.currentTime + Math.max(0, at)); }
      const ld = part.lead[cb][k]; if (ld !== null) for (const [r, v] of [[1, 0.1], [2, 0.055], [3, 0.03]]) this.tone(hz(s.root + 24 + ld) * r, spb * 2.1, { type: 'square', v: v * (1 + drive * 0.4), at, bus: B, lp: 2600, a: 0.012 });
      if (drive > 0.5 && k % 4 === 2) for (const n of part.stab[cb]) this.tone(hz(s.root + 24 + n), 0.09, { type: 'sawtooth', v: 0.09, at, bus: B, lp: 2200 }); else if (k === 4 || k === 12) for (const n of part.stab[cb]) this.tone(hz(s.root + 24 + n), 0.08, { type: 'sawtooth', v: 0.05, at, bus: B, lp: 1700 });
      this.next += spb; this.step++;
    }
  }
}
