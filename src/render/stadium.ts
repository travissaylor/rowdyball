import * as THREE from 'three';
import { Builder, chunk, at, inkUniforms, noiseTexture, printMaterial, softMaterial, col } from './print';
import { BASES, MOUND } from '../sim/match';
import type { Park } from '../sim/parks';
import { Rng } from '../sim/rng';

const groundVert = /* glsl */ `
attribute vec2 aEdge; varying vec2 vP; varying vec2 vE; varying float vD;
void main() { vP = vec2(position.x, -position.z); vE = aEdge; vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vD = c.w; gl_Position = c; }`;
const groundFrag = /* glsl */ `
precision highp float;
varying vec2 vP; varying vec2 vE; varying float vD;
uniform vec3 uTurf, uTurf2, uDirt, uChalk, uInk, uSky, uGlow, uSun, uFill; uniform float uMow, uRuckus, uTime, uShade; uniform vec3 uMud[6]; uniform sampler2D uNoise;
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
float band(float v, float w) { float f = abs(fract(v) - 0.5) * 2.0; return smoothstep(0.5 - w, 0.5 + w, f); }
void main() {
  vec2 p = vP; float r = length(p), m = 0.0, w = fwidth(r) * 0.8, bw = 0.05 + w * 0.12;
  vec4 big = texture2D(uNoise, p * 0.0105), mid = texture2D(uNoise, p * 0.071 + 0.3), fine = texture2D(uNoise, p * 0.53);
  if (uMow < 0.5) m = band((p.x + p.y) / 18.0, bw);
  else if (uMow < 1.5) m = band(length(p - vec2(0.0, 17.0)) / 14.0, bw);
  else if (uMow < 2.5) m = band(atan(p.x, p.y) * 5.0, bw * 1.4);
  else if (uMow < 3.5) m = abs(band(p.x / 18.0, bw) - band(p.y / 18.0, bw));
  else m = smoothstep(-0.2, 0.2, sin(p.x * 0.16 + sin(p.y * 0.11) * 1.6) + sin(p.y * 0.13) * 0.6);
  vec3 turf = mix(uTurf, uTurf2, m); float blade = fine.a * 0.55 + fine.r * 0.45, close = 1.0 - smoothstep(14.0, 70.0, vD);
  turf *= 0.84 + 0.3 * mid.g * (0.7 + 0.6 * big.b); turf *= mix(1.0, 0.7 + 0.6 * blade, 0.35 + 0.5 * close); turf = mix(turf, mix(turf, uDirt, 0.5) * 1.15, 0.42 * smoothstep(0.56, 0.8, big.g * 0.6 + mid.b * 0.4));
  // infield skin: a big scoop, minus the grass square. Noise frays every edge where cleats have been.
  float fray = (mid.r - 0.5) * 0.34 + (fine.b - 0.5) * 0.3 * close;
  float skin = max(length(p - vec2(0.0, 15.5)) - 28.0, abs(p.x) - p.y - 3.0);
  vec2 q = vec2(p.x + p.y, p.y - p.x) * 0.7071;
  float grass = max(max(-q.x, -q.y), max(q.x, q.y) - 21.0) + 2.2;
  float d = max(skin, -grass);
  d = min(d, length(p) - 4.6); d = min(d, length(p - vec2(0.0, ${MOUND.z.toFixed(1)})) - 2.7);
  float dirt = smoothstep(w + 0.14, -w - 0.14, d + fray * 0.7), lip = smoothstep(0.75, 0.0, abs(d + fray * 0.7));
  float trk = (1.0 - vE.x) * vE.y - 4.2 + fray, track = smoothstep(w + 0.2, -w - 0.2, trk);
  dirt = max(dirt, track);
  vec3 clay = uDirt * (0.8 + 0.26 * mid.b + 0.16 * big.r); clay *= mix(1.0, 0.8 + 0.42 * fine.a, 0.4 + 0.5 * close); clay *= 1.0 - 0.1 * smoothstep(0.62, 0.8, fine.r) * close;
  clay *= 1.0 - 0.16 * smoothstep(2.6, 0.6, length(vec2(abs(p.x) - 1.2, p.y))) * (0.6 + mid.g); // dug-in batter's boxes
  vec3 c = mix(turf, clay, dirt); c *= 1.0 - 0.2 * lip * (1.0 - track);
  float hill = length(p - vec2(0.0, ${MOUND.z.toFixed(1)})); c *= 1.0 + 0.12 * smoothstep(2.9, 0.4, hill) - 0.1 * smoothstep(0.5, 0.0, abs(hill - 2.6));
  // standing mud with a wet sheen and ragged banks
  float mud = 9.0; for (int i = 0; i < 6; i++) if (uMud[i].z > 0.0) mud = min(mud, length(p - uMud[i].xy) - uMud[i].z * (0.82 + 0.36 * mid.b) + (fine.b - 0.5) * 0.5);
  float bog = smoothstep(0.12, -0.12, mud); vec3 sludge = vec3(0.27, 0.2, 0.135) * (0.72 + 0.5 * mid.r); sludge = mix(sludge, uSky * 0.72, smoothstep(0.5, 0.72, mid.b * 0.6 + big.g * 0.4) * smoothstep(-0.7, -1.8, mud) * 0.62);
  c = mix(c * (1.0 - 0.3 * smoothstep(0.9, 0.0, mud)), sludge, bog);
  // chalk, scuffed
  float cw = max(0.085, w * 1.05), ch = 1e3;
  ch = min(ch, seg(p, vec2(1.0), vec2(75.0))); ch = min(ch, seg(p, vec2(-1.0, 1.0), vec2(-75.0, 75.0)));
  vec2 bx = vec2(abs(p.x) - 1.25, p.y); ch = min(ch, abs(max(abs(bx.x) - 0.62, abs(bx.y) - 1.25)));
  c = mix(c, uChalk, smoothstep(cw + w * 0.7 + 0.03, cw - w * 0.4 - 0.02, ch + (fine.g - 0.5) * 0.07 * close) * (0.78 + 0.2 * mid.a));
  // late sun: the third-base stands lay a long shadow over foul ground
  float sh = smoothstep(3.2, 4.8, dot(p - vec2(-36.0, 21.0), vec2(0.7071)) + 0.9 * step(0.5, fract((p.y - p.x) / 13.0)));
  c *= mix(vec3(1.0), mix(uFill * 0.72, vec3(1.0), sh), uShade); c *= mix(vec3(1.0), uSun, 0.75); c *= 1.0 - 0.14 * smoothstep(45.0, 100.0, r);
  float ring = smoothstep(0.8, 0.95, fract(r / 14.0 - uTime * 1.6)); c = mix(c, uGlow, uRuckus * ring * 0.24 * (1.0 - dirt));
  c = mix(c, uSky, clamp((vD - 70.0) / 340.0, 0.0, 0.5));
  gl_FragColor = vec4(c, 1.0);
}`;

const skyFrag = /* glsl */ `
precision highp float; varying vec3 vDir; uniform vec3 uTop, uLow, uGlow, uSun; uniform float uTime, uRuckus, uNight; uniform sampler2D uNoise;
void main() {
  vec3 d = normalize(vDir); float h = clamp(d.y * 1.55, 0.0, 1.0);
  vec3 c = mix(uLow, uTop, pow(h, 0.62));
  float sun = max(0.0, dot(d, normalize(vec3(-0.5, 0.17, -0.85)))); c += uSun * (pow(sun, 9.0) * 0.2 + pow(sun, 90.0) * 0.4) * (1.0 - uNight);
  vec2 u = d.xz / (max(d.y, 0.0) + 0.16); float n = texture2D(uNoise, u * 0.034 + uTime * 0.0007).b * 0.62 + texture2D(uNoise, u * 0.09 - uTime * 0.0011).b * 0.28 + texture2D(uNoise, u * 0.21).b * 0.1;
  float cl = smoothstep(0.5, 0.74, n) * smoothstep(0.0, 0.12, d.y); vec3 lit = mix(mix(uLow, vec3(1.0), 0.55), uTop * 0.7 + 0.12, smoothstep(0.62, 0.86, n)); c = mix(c, lit, cl * mix(0.82, 0.16, uNight));
  float star = texture2D(uNoise, d.xz / (d.y + 0.5) * 2.3).a; c += uNight * smoothstep(0.93, 0.99, star) * h * 0.8;
  c = mix(c, mix(c, uGlow, 0.35 + 0.15 * sin(uTime * 5.0)), uRuckus * (1.0 - h) * 0.7);
  gl_FragColor = vec4(c, 1.0);
}`;

/** Sun, sky fill and ground bounce for each park, plus how hard the shadows fall and whether it is night. */
const LIGHT: Record<string, { sun: string; fill: string; bounce: string; shade: number; night: number }> = {
  cannery: { sun: '#ffe6bc', fill: '#93aec6', bounce: '#8a6a4c', shade: 1, night: 0 },
  crucible: { sun: '#ffc08a', fill: '#8c6684', bounce: '#8a4430', shade: 0.8, night: 0.35 },
  shelf: { sun: '#fff5e0', fill: '#a2c0e4', bounce: '#8c8458', shade: 0.9, night: 0 },
  rooftop: { sun: '#eef0ff', fill: '#7660c4', bounce: '#46508c', shade: 0, night: 1 },
  bog: { sun: '#f6f0d2', fill: '#9cb2aa', bounce: '#6a6a42', shade: 0.4, night: 0 },
};

const ADS: Record<string, string[]> = {
  cannery: ['GRUMBLE SARDINES|PACKED TIGHT', "LAFFERTY'S ROPE|KNOT FOR SALE", 'FOG HORN TONIC|WAKE EVERYONE', 'BILGE PUMP DEPOT|WE FEEL SUNK'],
  crucible: ['TULLY & SON ANVILS|DROP BY', 'HOT PIE|NO, HOTTER', 'EARPLUG WAREHOUSE|WHAT?', 'BIG BOLT CO.|NUTS INCLUDED'],
  shelf: ['EDGE INSURANCE|STEP BACK', 'GOAT CHEESE|FROM THAT GOAT', 'ECHO REPAIR|REPAIR REPAIR', 'KERR ROPEWAY|MOSTLY UP'],
  rooftop: ['ALL NITE EGGS|STILL OPEN', 'COFFEE BY THE BUCKET', 'BLACKOUT CURTAINS|NEVER SOLD ONE', 'PILLOW MUSEUM|DO NOT TOUCH'],
  bog: ['BOUDREAU HEXES|CASH ONLY', 'ONE LEFT BOOT|FOUND', 'TOE CLUB|NINE OR FEWER', "MUDDY'S LAUNDRY|WHY BOTHER"],
};

function adTexture(park: Park): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d')!;
  ADS[park.id].forEach((s, i) => {
    const [a, b] = s.split('|'), ox = (i % 2) * 512, oy = Math.floor(i / 2) * 256, inks = [park.ink.trim, park.ink.ink, park.ink.glow, park.ink.trim], fg = i === 1 ? park.ink.trim : park.ink.ink;
    x.fillStyle = inks[i]; x.fillRect(ox, oy, 512, 256); x.strokeStyle = fg; x.lineWidth = 10; x.strokeRect(ox + 14, oy + 14, 484, 228);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    let sz = 92; const fit = (t: string, font: string, max: number) => { x.font = `${sz}px ${font}`; while (x.measureText(t).width > max) x.font = `${--sz}px ${font}`; };
    fit(a, '"Rowdy Block"', 440); x.fillText(a, ox + 256, oy + (b ? 104 : 134)); if (b) { sz = 52; fit(b, '"Rowdy Gothic"', 420); x.fillText(b, ox + 256, oy + 190); }
  });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

/** A section of packed seats, painted once and repeated along the upper decks. */
function deckTexture(shirts: string[]): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d')!, rng = new Rng(5), R = 13, rh = 512 / R, skin = ['#d9a077', '#b57a50', '#8a5636', '#5e3a26', '#e8b890']; x.fillStyle = '#2b2a31'; x.fillRect(0, 0, 1024, 512);
  for (let r = 0; r < R; r++) { const y = r * rh; x.fillStyle = r % 2 ? '#34333c' : '#3c3b45'; x.fillRect(0, y + rh * 0.62, 1024, rh * 0.38); for (let i = 0; i < 46; i++) { if (rng.chance(0.07) || i % 23 === 0) continue; const px = (i + 0.5 + rng.range(-0.16, 0.16)) * (1024 / 46), k = rng.range(0.85, 1.1), t = rng.next(); x.fillStyle = shirts[rng.int(shirts.length)]; x.beginPath(); x.ellipse(px, y + rh * 0.8, 8.6 * k, 12, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(0,0,0,.2)'; x.beginPath(); x.ellipse(px + 4, y + rh * 0.84, 5, 11, 0, 0, 7); x.fill(); x.fillStyle = skin[rng.int(5)]; if (t < 0.16) { x.fillRect(px - 10, y + rh * 0.16, 3.6, 17); x.fillRect(px + 6.4, y + rh * 0.16, 3.6, 17); } x.beginPath(); x.ellipse(px, y + rh * 0.4, 5.4 * k, 6.6 * k, 0, 0, 7); x.fill(); x.fillStyle = t > 0.5 ? shirts[rng.int(shirts.length)] : '#241c1a'; x.beginPath(); x.ellipse(px, y + rh * 0.32, 5.8 * k, 4.4 * k, 0, Math.PI, 0); x.fill(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

export class Stadium {
  group = new THREE.Group(); private geos: THREE.BufferGeometry[] = []; private mats: THREE.Material[] = []; private tex: THREE.Texture[] = [];
  private moving: ((t: number, cheer: number) => void)[] = []; sky: THREE.Mesh; ground: THREE.ShaderMaterial; vents: THREE.Mesh[] = []; bumpers: THREE.Mesh[] = [];

  constructor(public park: Park, quality: number) {
    const I = park.ink, U = inkUniforms, b = new Builder(), rng = new Rng(99);
    const LT = LIGHT[park.id]; noiseTexture(); U.uInk.value.set(I.ink); U.uSky.value.set(I.sky); U.uGlow.value.set(I.glow); U.uSun.value.set(LT.sun); U.uFill.value.set(LT.fill); U.uBounce.value.set(LT.bounce);
    const T = (g: THREE.BufferGeometry, m: THREE.Material) => { this.geos.push(g); this.mats.push(m); const o = new THREE.Mesh(g, m); this.group.add(o); return o; };

    // sky
    const sm = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uTop: { value: col(I.sky2) }, uLow: { value: col(I.sky) }, uGlow: U.uGlow, uSun: U.uSun, uTime: U.uTime, uRuckus: U.uRuckus, uNoise: U.uNoise, uNight: { value: LT.night } }, vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: skyFrag });
    this.sky = T(new THREE.SphereGeometry(600, 24, 16), sm); this.sky.renderOrder = -10;

    // ground fan
    const pos: number[] = [], edge: number[] = [], cx = 0, cz = 30;
    for (const w of park.walls) { const pd = (cx - w.ax) * w.nx + (cz - w.az) * w.nz; pos.push(cx, 0, -cz, w.bx, 0, -w.bz, w.ax, 0, -w.az); edge.push(0, pd, 1, pd, 1, pd); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 2));
    this.ground = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: groundVert, fragmentShader: groundFrag, uniforms: { ...U, uTurf: { value: col(I.turf) }, uTurf2: { value: col(I.turf2) }, uDirt: { value: col(I.dirt) }, uChalk: { value: col('#fffaf0') }, uMow: { value: park.mow }, uShade: { value: LT.shade }, uMud: { value: Array.from({ length: 6 }, (_, i) => { const q = park.quirks.filter((k) => k.kind === 'mud')[i]; return q?.kind === 'mud' ? new THREE.Vector3(q.x, q.z, q.r) : new THREE.Vector3(); }) } } });
    T(gg, this.ground);

    // walls, stands, crowd
    const crowd: { x: number; y: number; z: number; ry: number }[] = [], adGeo = new Builder(), deck = new Builder(); let adN = 0, decks = 0;
    park.walls.forEach((w, wi) => {
      const len = Math.hypot(w.bx - w.ax, w.bz - w.az), ry = Math.atan2(-(w.bz - w.az), w.bx - w.ax) * -1, mx = (w.ax + w.bx) / 2, mz = (w.az + w.bz) / 2, h = w.h;
      const p = (u: number, off: number, y: number): number[] => [w.ax + (w.bx - w.ax) * u - w.nx * off, y, -(w.az + (w.bz - w.az) * u - w.nz * off)];
      b.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, h), p(0, 0, h), I.wall); b.quad(p(0, 0, h), p(1, 0, h), p(1, 0.7, h), p(0, 0.7, h), I.trim); b.quad(p(0, -0.03, h - 0.35), p(1, -0.03, h - 0.35), p(1, -0.03, h), p(0, -0.03, h), I.trim);
      b.quad(p(1, 0.7, -8), p(0, 0.7, -8), p(0, 0.7, h), p(1, 0.7, h), I.wall);
      if (w.fair && h >= 3 && len > 14) {
        const n = Math.floor(len / 15), ah = Math.min(h - 0.9, 5), aw = ah * 2.1;
        for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, c = p(u, -0.08, h / 2 - 0.1), g = new THREE.PlaneGeometry(aw, ah), k = adN++ % 4, uv = g.getAttribute('uv'); for (let j = 0; j < 4; j++) uv.setXY(j, uv.getX(j) * 0.5 + (k % 2) * 0.5, uv.getY(j) * 0.5 + (k < 2 ? 0.5 : 0)); adGeo.add(g, at(c[0], c[1], c[2], 0, Math.atan2(w.nx, -w.nz), 0), '#ffffff'); }
      }
      const open = (park.id === 'cannery' && w.fair && mx > 8) || (park.id === 'shelf' && w.fair && Math.abs(mx) < 60) || (park.id === 'rooftop' && w.fair) || (park.id === 'crucible' && w.fair && Math.abs(mx) < 24) || (park.id === 'bog' && w.fair && Math.abs(mx) < 22);
      if (open) return;
      const face = Math.atan2(w.nx, -w.nz), rows = w.fair ? 6 : park.id === 'rooftop' ? 4 : 9, base = Math.max(1.2, h * 0.72);
      for (let r = 0; r < rows; r++) {
        const off = 1.4 + r * 1.3, y = base + r * 0.92; b.quad(p(0, off - 0.65, y), p(1, off - 0.65, y), p(1, off + 0.65, y), p(0, off + 0.65, y), '#77747a'); b.quad(p(0, off - 0.65, y - 0.92), p(1, off - 0.65, y - 0.92), p(1, off - 0.65, y), p(0, off - 0.65, y), r % 2 ? '#4a4850' : I.ink);
        const n = Math.floor(len / 1.05); for (let i = 0; i < n; i++) if (rng.chance(0.93)) { const q = p((i + 0.5 + rng.range(-0.2, 0.2)) / n, off, y); crowd.push({ x: q[0], y, z: q[2], ry: face }); }
      }
      // back wall, then an upper deck with its own painted crowd, a lit fascia and a roof on posts
      let top = base + rows * 0.92, o2 = 1.4 + rows * 1.3; b.quad(p(1, o2 - 0.6, -8), p(0, o2 - 0.6, -8), p(0, o2 - 0.6, top + 1), p(1, o2 - 0.6, top + 1), I.wall);
      if (park.id !== 'rooftop' && (!w.fair || Math.abs(mx) > 42)) {
        const y0 = top + 2.6, y1 = y0 + 8.4, d0 = o2 - 3.4, d1 = o2 + 6.4, reps = Math.max(1, Math.round(len / 26)), g = new THREE.BufferGeometry(), A = p(0, d0, y0), B = p(1, d0, y0), C = p(1, d1, y1), D = p(0, d1, y1);
        g.setAttribute('position', new THREE.Float32BufferAttribute([...A, ...B, ...C, ...A, ...C, ...D], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, reps, 0, reps, 1, 0, 0, reps, 1, 0, 1], 2)); g.computeVertexNormals(); deck.add(g, null, '#ffffff'); decks++;
        b.quad(p(0, d0 - 0.02, y0 - 1.9), p(1, d0 - 0.02, y0 - 1.9), p(1, d0, y0 + 0.5), p(0, d0, y0 + 0.5), I.wall); b.quad(p(0, d0 - 0.06, y0 - 1.25), p(1, d0 - 0.06, y0 - 1.25), p(1, d0 - 0.06, y0 - 0.35), p(0, d0 - 0.06, y0 - 0.35), I.glow); b.quad(p(0, d0, y0 - 1.9), p(1, d0, y0 - 1.9), p(1, o2, y0 - 1.9), p(0, o2, y0 - 1.9), I.ink);
        b.quad(p(0, d0 + 1.6, y1 + 4.4), p(1, d0 + 1.6, y1 + 4.4), p(1, d1 + 1.2, y1 + 3.2), p(0, d1 + 1.2, y1 + 3.2), I.wall); b.quad(p(0, d0 + 1.6, y1 + 3.5), p(1, d0 + 1.6, y1 + 3.5), p(1, d0 + 1.6, y1 + 4.4), p(0, d0 + 1.6, y1 + 4.4), I.trim); b.quad(p(1, d1 + 0.4, -8), p(0, d1 + 0.4, -8), p(0, d1 + 0.4, y1 + 3.3), p(1, d1 + 0.4, y1 + 3.3), I.wall);
        for (let i = 0; i <= Math.floor(len / 11); i++) { const q = p(Math.min(0.99, 0.01 + (i * 11) / len), d1 - 0.8, 0); b.box(q[0], y1 + 1.7, q[2], 0.32, 4.2, 0.32, I.ink); }
        top = y1 + 4.4; o2 = d1;
      }
      void wi; void ry; void mz;
    });
    // foul poles, bases, mound, plate
    const F0 = park.walls[0], F1 = park.walls[park.fence.length - 1];
    for (const [x, z] of [[F0.ax, F0.az], [F1.ax, F1.az]]) b.cyl(x, 8, -z, 0.22, 0.22, 16, I.glow, 8);
    for (let i = 1; i < 4; i++) b.add(chunk(1.15, 0.24, 1.15, 0.4), at(BASES[i].x, 0.08, -BASES[i].z, 0, Math.PI / 4), '#fffaf0');
    b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 5), at(0, 0.03, 0.05, 0, Math.PI / 5), '#fffaf0'); b.box(MOUND.x, 0.1, -MOUND.z, 0.9, 0.1, 0.25, '#fffaf0');
    this.setPieces(b, park, crowd, rng, T);
    const big = T(b.build(), printMaterial({ double: true })); big.name = 'stadium';
    const tx = adTexture(park); this.tex.push(tx); T(adGeo.build(), printMaterial({ map: tx })); if (decks) { const dt = deckTexture(I.crowd); this.tex.push(dt); T(deck.build(), printMaterial({ map: dt, double: true })); }
    this.signs(park, T); this.towers(park, LT.night, T);

    // quirks
    for (const q of park.quirks) {
      if (q.kind === 'vent') { const v = T(new Builder().add(new THREE.CylinderGeometry(q.r, q.r, 0.1, 20), null, '#2a1a22').add(new THREE.TorusGeometry(q.r, 0.22, 6, 22), at(0, 0.06, 0, Math.PI / 2), I.trim).box(0, 0.08, 0, q.r * 1.8, 0.08, 0.25, '#7a5a5a').box(0, 0.08, q.r * 0.5, q.r * 1.5, 0.08, 0.25, '#7a5a5a').box(0, 0.08, -q.r * 0.5, q.r * 1.5, 0.08, 0.25, '#7a5a5a').build(), printMaterial()); v.position.set(q.x, 0, -q.z); this.vents.push(v); }
      if (q.kind === 'bumper') { const m = T(new Builder().add(new THREE.CylinderGeometry(q.r * 0.8, q.r, q.h * 0.7, 18), at(0, q.h * 0.35, 0), '#ffd9ec').add(new THREE.CylinderGeometry(q.r, q.r * 0.9, q.h * 0.35, 18), at(0, q.h * 0.82, 0), '#ff5fa2').add(new THREE.CylinderGeometry(q.r * 0.55, q.r * 0.55, 0.1, 5), at(0, q.h + 0.03, 0), '#ffc94a').build(), printMaterial()); m.position.set(q.x, 0, -q.z); this.bumpers.push(m); }
      if (q.kind === 'belt') {
        const bg = new Builder().box(0, 0.03, 0, q.hw * 2, 0.06, q.hd * 2, '#3a4a4c').box(0, 0.18, -q.hd, q.hw * 2, 0.1, 0.3, I.glow).box(0, 0.12, q.hd, q.hw * 2, 0.06, 0.3, I.glow); T(bg.build(), printMaterial()).position.set(q.x, 0, -q.z);
        const ch = new Builder(); for (let i = 0; i < 10; i++) { ch.box(i * 3 - 0.35, 0.08, -q.hd * 0.42, 0.45, 0.03, q.hd * 1.05, I.trim, 0.62); ch.box(i * 3 - 0.35, 0.08, q.hd * 0.42, 0.45, 0.03, q.hd * 1.05, I.trim, -0.62); }
        const cm = T(ch.build(), printMaterial()); cm.position.set(q.x - q.hw + 1.2, 0, -q.z); this.moving.push((t) => { cm.position.x = q.x - q.hw + 1.2 + ((t * q.vx * 0.33) % 3) - 1.2; });
      }
    }

    // crowd
    const cap = quality > 1 ? 2600 : quality > 0 ? 1500 : 700, keep = Math.min(1, cap / crowd.length), list = crowd.filter(() => rng.chance(keep)), ball = (r: number) => { const g = new THREE.IcosahedronGeometry(r, 1); return g; };
    const cg = new Builder().add(new THREE.CylinderGeometry(0.17, 0.27, 0.72, 7, 1, true), at(0, 0.4, 0), '#ffffff', 1).add(ball(0.17), at(0, 0.94, 0.02), '#e0a478').add(new THREE.CylinderGeometry(0.17, 0.175, 0.1, 7), at(0, 1.05, 0), '#ffffff', 1).add(new THREE.CylinderGeometry(0.05, 0.075, 0.46, 5, 1, true), at(0.27, 0.62, 0.08, 0.5, 0, -0.25), '#ffffff', 2).add(new THREE.CylinderGeometry(0.05, 0.075, 0.46, 5, 1, true), at(-0.27, 0.62, 0.08, 0.5, 0, 0.25), '#ffffff', 2).build();
    const cm = new THREE.InstancedMesh(cg, printMaterial({ crowd: true }), list.length), ic = new Float32Array(list.length * 4), ia = new Float32Array(list.length * 3), m = new THREE.Matrix4();
    list.forEach((p, i) => { m.compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.ry, 0)), new THREE.Vector3(1.15, rng.range(1, 1.3), 1.15)); cm.setMatrixAt(i, m); ic.set([rng.next(), rng.next(), rng.next(), 0], i * 4); col(rng.pick(I.crowd)).toArray(ia, i * 3); });
    cg.setAttribute('iCrowd', new THREE.InstancedBufferAttribute(ic, 4)); cg.setAttribute('iA', new THREE.InstancedBufferAttribute(ia, 3)); cm.frustumCulled = false; this.geos.push(cg); this.mats.push(cm.material as THREE.Material); this.group.add(cm);
  }

  private setPieces(b: Builder, park: Park, crowd: { x: number; y: number; z: number; ry: number }[], rng: Rng, T: (g: THREE.BufferGeometry, m: THREE.Material) => THREE.Mesh) {
    const I = park.ink, plane = (y: number, c: string) => b.quad([-420, y, 160], [420, y, 160], [420, y, -520], [-420, y, -520], c);
    const spin = (g: Builder, x: number, y: number, z: number, f: (o: THREE.Mesh, t: number, cheer: number) => void) => { const o = T(g.build(), printMaterial({ double: true })); o.position.set(x, y, z); this.moving.push((t, c) => f(o, t, c)); return o; };
    if (park.id === 'cannery') {
      plane(-3, '#3f8f94'); for (let i = 0; i < 60; i++) b.box(rng.range(-60, 260), -2.9, -rng.range(60, 330), rng.range(4, 12), 0.05, 0.5, '#8fc7b8');
      for (const [x, z, s] of [[-70, 112, 1], [-34, 122, 1.25], [-104, 86, 0.9]]) { b.box(x, 9 * s, -z, 26 * s, 24 * s, 16, '#c94f3a'); b.box(x, 21 * s, -z, 28 * s, 2, 18, I.trim); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) b.box(x - 9 * s + i * 6 * s, 8 * s + j * 7 * s, -z + 8.1, 3, 3.6, 0.3, i * j === 2 ? '#f2a33a' : I.ink); b.cyl(x + 8 * s, 27 * s, -z, 1.6, 2, 14 * s, '#e8d6ae'); b.cyl(x + 8 * s, 33 * s, -z, 1.75, 1.75, 2, '#c94f3a'); }
      // lighthouse, tugboat and gantry crane beyond the short porch
      b.cyl(96, 10, -132, 3, 5, 30, I.trim); b.cyl(96, 10, -132, 3.9, 4.3, 5, '#c94f3a'); b.cyl(96, 20, -132, 3.3, 3.6, 5, '#c94f3a'); b.cyl(96, 27, -132, 3, 3, 4, I.glow); b.cyl(96, 31, -132, 0.4, 3.6, 3, I.ink);
      spin(new Builder().box(0, 0, 0, 20, 4, 7, I.ink).box(0, 2.2, 0, 21, 0.8, 8, '#f2a33a').box(-2, 5, 0, 8, 5, 5, I.trim).box(-2, 5.6, 2.6, 5, 1.6, 0.2, I.ink).cyl(4.5, 7, 0, 1.3, 1.5, 6, '#c94f3a').cyl(4.5, 9.4, 0, 1.36, 1.36, 1.2, I.ink), 74, -1.6, -104, (o, t, c) => { o.position.y = -1.6 + Math.sin(t * 1.4) * 0.6 + c * Math.abs(Math.sin(t * 9)) * 1.5; o.rotation.z = Math.sin(t * 1.1) * 0.05; });
      spin(new Builder().box(0, 17, 0, 2, 34, 2, '#f2a33a').box(14, 33, 0, 44, 2, 2, '#f2a33a').box(-8, 30, 0, 5, 5, 4, I.ink).box(32, 24, 0, 0.3, 16, 0.3, I.ink).box(32, 15, 0, 6, 4, 4, '#c94f3a'), 14, 0, -128, (o, t) => { o.rotation.y = Math.sin(t * 0.25) * 0.35 - 0.2; });
    } else if (park.id === 'crucible') {
      plane(-3, '#5c2230');
      for (const [x, z, h] of [[-96, 104, 46], [-62, 128, 60], [58, 130, 54], [92, 108, 42], [-20, 150, 40], [26, 156, 50]]) { b.cyl(x, h / 2 - 3, -z, 3.4, 5.2, h, '#54303c', 12); b.cyl(x, h - 5, -z, 3.9, 3.9, 3, I.trim, 12); b.cyl(x, h * 0.55, -z, 4.7, 4.8, 1.4, '#d8452c', 12); }
      b.box(0, 13, -124, 70, 32, 14, '#6e3440'); b.box(0, 30, -124, 74, 2.4, 16, I.trim); for (let i = -4; i <= 4; i++) b.box(i * 7.4, 18, -116.8, 4.4, 11, 0.4, i % 3 === 0 ? '#ffd23c' : '#f0a24a');
      spin(new Builder().add(new THREE.CylinderGeometry(5, 3.6, 8, 14), null, I.ink).add(new THREE.TorusGeometry(5.1, 0.6, 6, 18), at(0, 4, 0, Math.PI / 2), I.trim).add(new THREE.CylinderGeometry(4.5, 4.5, 0.6, 14), at(0, 3.9, 0), '#ffd23c'), 0, 17, -106, (o, t, c) => { o.rotation.z = Math.sin(t * 0.7) * 0.14 + c * 0.8; });
      const gear = (r: number, c: string) => { const g = new Builder().add(new THREE.CylinderGeometry(r, r, 1.4, 20), at(0, 0, 0, Math.PI / 2), c).add(new THREE.CylinderGeometry(r * 0.4, r * 0.4, 1.7, 14), at(0, 0, 0, Math.PI / 2), I.ink); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.box(Math.cos(a) * r, Math.sin(a) * r, 0, r * 0.26, r * 0.26, 1.4, c, 0, 0, a); } return g; };
      spin(gear(11, '#d8452c'), -44, 20, -112, (o, t, c) => { o.rotation.z = t * (0.4 + c * 4); }); spin(gear(7.5, '#f0a24a'), -27.4, 28.5, -112, (o, t, c) => { o.rotation.z = -t * (0.587 + c * 5.87) + 0.13; }); spin(gear(10, '#54303c'), 44, 22, -112, (o, t, c) => { o.rotation.z = -t * (0.35 + c * 3); });
    } else if (park.id === 'shelf') {
      plane(-60, '#dfe9e2');
      const peak = (x: number, z: number, h: number, r: number, c: string) => { b.add(new THREE.ConeGeometry(r, h, 6), at(x, h / 2 - 50, -z, 0, x), c); b.add(new THREE.ConeGeometry(r * 0.36, h * 0.36, 6), at(x, h * 0.82 - 50, -z, 0, x), '#fff4da'); };
      peak(-150, 210, 150, 80, '#8a72a8'); peak(-60, 270, 175, 90, '#9d88b8'); peak(60, 250, 160, 85, '#8a72a8'); peak(165, 230, 165, 85, '#9d88b8'); peak(230, 130, 130, 70, '#7a5a94'); peak(-235, 120, 135, 70, '#7a5a94');
      b.add(new THREE.CylinderGeometry(118, 70, 60, 16), at(0, -30.6, -28), '#a07a86');
      for (let i = 0; i < 16; i++) b.ball(rng.range(-240, 240), rng.range(-26, -8), -rng.range(150, 260), rng.range(18, 34), rng.range(4, 8), 12, '#fffaf0');
      for (const x of [-52, 0, 52]) { b.cyl(x, 12, -(x ? 122 : 130), 0.35, 0.6, 30, I.ink, 6); b.ball(x, 27.5, -(x ? 122 : 130), 1.3, 1.3, 1.3, I.glow); }
      b.box(0, 30, -170, 420, 0.25, 0.25, I.ink); for (const k of [0, 1]) spin(new Builder().box(0, 0, 0, 7, 5, 4, k ? '#d98b3a' : '#5a3a74').box(0, 0.7, 2.1, 5.4, 1.8, 0.2, '#fff4da').box(0, 4, 0, 0.3, 4, 0.3, I.ink), 0, 24, -170, (o, t) => { o.position.x = ((t * 6 + k * 170) % 340) - 170; });
    } else if (park.id === 'rooftop') {
      plane(-70, '#1a1440'); const cs = ['#2f2766', '#3a2f78', '#241c4e', '#54307a'];
      for (let i = 0; i < 62; i++) { const a = rng.range(-1.7, 1.7), r = rng.range(118, 250), x = Math.sin(a) * r, z = Math.cos(a) * r, h = rng.range(60, 118) * (r > 170 ? 1.25 : 0.86), w = rng.range(14, 26); b.box(x, h / 2 - 70, -z, w, h, w, cs[i % 4]); const lit = ['#ffc94a', '#8ff0d2', '#ff5fa2'][i % 3]; for (let j = 0; j < 9; j++) b.box(x + rng.range(-0.38, 0.38) * w, h - 74 - rng.int(9) * 3.6, -z + w / 2 + 0.1, 1.6, 2, 0.2, lit); }
      for (const [x, z] of [[-62, 88], [64, 84]]) { b.box(x, -20, -z, 24, 46, 18, '#3a2f78'); b.cyl(x, 13, -z, 4.6, 4.6, 9, '#b45a8c', 12); b.cyl(x, 19, -z, 0.3, 5.2, 4, '#7a2f7e', 12); for (const d of [-3, 3]) b.box(x + d, 5.5, -z, 0.5, 7, 0.5, I.ink); for (let i = 0; i < 9; i++) crowd.push({ x: x - 10 + i * 2.4, y: 3, z: -z + 8, ry: Math.atan2(-x, z) }); }
      const sign = (t: string, c1: string) => { const g = new Builder(); [...t].forEach((_, i) => g.box((i - (t.length - 1) / 2) * 5.6, 0, 0, 4.8, 7, 0.8, c1)); return g; };
      spin(sign('AWAKE', '#ff5fa2').box(0, -6, -0.6, 30, 0.6, 0.6, I.ink), 0, 21, -100, (o, t, c) => { o.visible = c < 0.3 || Math.sin(t * 26) > -0.2; });
      const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d')!; x.font = '118px "Rowdy Block"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff6d8'; [...'AWAKE'].forEach((ch, i) => x.fillText(ch, 256 + (i - 2) * 96, 70)); const tx = new THREE.CanvasTexture(c); this.tex.push(tx);
      const m = T(new Builder().add(new THREE.PlaneGeometry(29.8, 7.4), null, '#ffffff').build(), printMaterial({ map: tx })); m.position.set(0, 21, -99.4);
    } else {
      plane(-1.2, '#5f7a5a'); for (let i = 0; i < 34; i++) b.cyl(rng.range(-190, 190), -1.1, -rng.range(104, 260), rng.range(3, 9), rng.range(3, 9), 0.1, '#7f9a6a', 9);
      for (let i = 0; i < 26; i++) { const a = rng.range(-1.5, 1.5), r = rng.range(118, 190), x = Math.sin(a) * r, z = Math.cos(a) * r, h = rng.range(20, 36); if (Math.abs(x) < 26 && r < 150) continue; b.cyl(x, h / 2 - 2, -z, 0.9, 2.4, h, '#4a3a34', 6); for (let k = 0; k < 3; k++) b.ball(x + rng.range(-6, 6), h + rng.range(-3, 4), -z + rng.range(-3, 3), rng.range(7, 11), rng.range(3, 5), 7, ['#5f7a3a', '#728d42', '#8c6fb0'][k]); }
      // the thing in center field
      const eyeG = () => new Builder().ball(0, 0, 0, 4.2, 4.2, 4.2, '#8fa83a').ball(0, 0.3, 1.4, 3.3, 3.3, 3.2, '#f4f0c8').ball(0, 0.2, 4.1, 0.8, 2.2, 0.7, '#1a1420');
      b.ball(0, -2, -112, 25, 13, 15, '#6f8f2f', 0, 16); b.ball(0, 0.5, -100.5, 17, 2.2, 5, '#5a7626', 0, 14); b.ball(0, -2.6, -99.5, 20, 3.6, 7, '#d9cf7a', 0, 14); for (const [x, y] of [[-13, 6], [14, 5], [-6, 9], [7, 9.5]]) b.ball(x, y, -104, 1.6, 1.2, 1.6, '#9db84a');
      for (const s of [-1, 1]) spin(eyeG(), 10 * s, 11, -103, (o, t, c) => { const bl = (t + s * 0.05) % 5 < 0.16 ? 0.12 : 1; o.scale.set(1 + c * 0.25, bl * (1 + c * 0.35), 1 + c * 0.2); o.rotation.y = Math.sin(t * 0.5) * 0.4; });
    }
  }

  /** Distances painted on the wall, in feet. */
  private signs(park: Park, T: (g: THREE.BufferGeometry, m: THREE.Material) => THREE.Mesh) {
    const c = document.createElement('canvas'); c.width = 768; c.height = 128; const x = c.getContext('2d')!, g = new Builder(), at3 = [park.fence[0], park.fence[Math.floor(park.fence.length / 2)], park.fence[park.fence.length - 1]]; x.font = '104px "Rowdy Block"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = park.ink.trim;
    at3.forEach(([deg, dist], i) => {
      x.fillText(String(Math.round(dist * 3.95)), 128 + i * 256, 70); const a = ((deg ? deg * 0.93 : 3.4) * Math.PI) / 180, dx = Math.sin(a), dz = Math.cos(a), w = park.walls.find((q) => { const den = dx * q.nx + dz * q.nz, t = (q.ax * q.nx + q.az * q.nz) / den, ex = q.bx - q.ax, ez = q.bz - q.az, u = ((dx * t - q.ax) * ex + (dz * t - q.az) * ez) / (ex * ex + ez * ez); return q.fair && t > 0 && u >= 0 && u <= 1; }); if (!w) return;
      const len = Math.hypot(w.bx - w.ax, w.bz - w.az), ads = w.h >= 3 && len > 14, gap = ads ? 1.7 / len : 0.25, near = i === 2 ? 1 - gap : gap, X = w.ax + (w.bx - w.ax) * near, Z = w.az + (w.bz - w.az) * near, hh = Math.min(ads ? 1.2 : 1.7, w.h * 0.62), pl = new THREE.PlaneGeometry(hh * 2, hh), uv = pl.getAttribute('uv'); for (let j = 0; j < 4; j++) uv.setXY(j, (uv.getX(j) + i) / 3, uv.getY(j)); g.add(pl, at(X + w.nx * 0.14, w.h * 0.46, -(Z + w.nz * 0.14), 0, Math.atan2(w.nx, -w.nz), 0), '#ffffff');
    });
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; this.tex.push(t); T(g.build(), printMaterial({ map: t }));
  }
  /** Lattice light towers with banks of lamps. They matter most after dark. */
  private towers(park: Park, night: number, T: (g: THREE.BufferGeometry, m: THREE.Material) => THREE.Mesh) {
    const g = new Builder(), lamps = new Builder(), glow: number[] = [], H = park.id === 'rooftop' ? 27 : 38; for (const [deg, r] of [[-62, 96], [-37, 122], [37, 122], [62, 96]]) {
      const a = (deg * Math.PI) / 180, x = Math.sin(a) * r, z = -Math.cos(a) * r, ry = Math.atan2(-x, -z), c = Math.cos(ry), s = Math.sin(ry); for (const k of [-1, 1]) g.box(x + c * k * 1.1, H / 2 - 4, z - s * k * 1.1, 0.38, H + 8, 0.38, '#5c606c', ry); for (let i = 0; i < 9; i++) g.box(x, i * (H / 9) + 1, z, 2.9, 0.18, 0.18, '#5c606c', ry, 0, i % 2 ? 0.75 : -0.75); g.box(x, H + 2.4, z, 9.4, 5.6, 0.7, '#3c3f49', ry);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const u = (i - 2.5) * 1.5, lx = x + c * u + s * 0.5, lz = z - s * u + c * 0.5, ly = H + 0.7 + j * 1.7; lamps.add(new THREE.CircleGeometry(0.6, 10), at(lx, ly, lz, 0, ry), '#fffbe8'); if (night > 0.2 && j === 1 && i % 2) glow.push(lx + s, ly, lz + c); }
    }
    T(g.build(), printMaterial()); T(lamps.build(), printMaterial({ flat: 1 }));
    if (glow.length) { const q = new THREE.PlaneGeometry(1, 1), ig = new THREE.InstancedBufferGeometry(), n = glow.length / 3; ig.index = q.index; ig.setAttribute('position', q.getAttribute('position')); const S = new Float32Array(n * 4), C = new Float32Array(n * 4); for (let i = 0; i < n; i++) { S.set([glow[i * 3], glow[i * 3 + 1], glow[i * 3 + 2], 15], i * 4); C.set([0.8, 0.82, 1, 0.2 * night], i * 4); } ig.setAttribute('iS', new THREE.InstancedBufferAttribute(S, 4)); ig.setAttribute('iT', new THREE.InstancedBufferAttribute(C, 4)); const m = T(ig, softMaterial(true)); m.frustumCulled = false; m.renderOrder = 6; }
  }

  update(t: number, cheer: number) { for (const f of this.moving) f(t, cheer); }
  dispose() { for (const g of this.geos) g.dispose(); for (const m of this.mats) m.dispose(); for (const t of this.tex) t.dispose(); this.group.removeFromParent(); }
}
