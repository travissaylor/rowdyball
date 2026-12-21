import type { Team } from '../sim/types';

/** The mascot ball: one black eye, one plaster, one missing tooth. */
export const ballFace = (r = 50) => `<g transform="scale(${r / 50})"><circle r="50" fill="#fffdf4" stroke="#17131c" stroke-width="7"/><path d="M-34-33q16 32-1 66M34-33q-16 32 1 66" fill="none" stroke="#e8332c" stroke-width="4" stroke-dasharray="7 5"/><ellipse cx="-14" cy="-10" rx="13" ry="14" fill="#8a5fc0"/><circle cx="-14" cy="-9" r="8" fill="#fffdf4" stroke="#17131c" stroke-width="3"/><circle cx="-12" cy="-8" r="3.5" fill="#17131c"/><circle cx="16" cy="-10" r="10" fill="#fffdf4" stroke="#17131c" stroke-width="3.5"/><circle cx="14" cy="-9" r="4.5" fill="#17131c"/><path d="M-27-25l20 6M30-28l-20 8" stroke="#17131c" stroke-width="7" stroke-linecap="round"/><path d="M-20 13q20 24 42-3l-3 16q-18 14-34 1z" fill="#17131c"/><path d="M-10 19l9 3-1 7-8-3zM10 20l8-5-1 7-6 4z" fill="#fffdf4"/><g transform="translate(25 -36) rotate(32)"><rect x="-13" y="-5" width="26" height="10" rx="5" fill="#f2a98a" stroke="#17131c" stroke-width="2.5"/></g></g>`;

export function logo(cls = 'logo'): string {
  const L = (ch: string, x: number, y: number, r: number, s = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><text class="lo">${ch}</text></g><g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><text class="li">${ch}</text></g>`;
  return `<svg class="${cls}" viewBox="0 0 620 330" role="img" aria-label="Rowdyball"><g transform="rotate(-4 310 165)">
  <path class="lb" d="M18 292L602 262 594 300 26 326z"/>
  ${L('R', 62, 150, -9)}${L('W', 268, 138, 4, 1.04)}${L('D', 398, 146, -5)}${L('Y', 500, 150, 9)}
  ${L('B', 130, 288, 5, 1.12)}${L('A', 246, 284, -6, 1.12)}${L('L', 352, 290, 4, 1.12)}${L('L', 446, 280, -8, 1.12)}
  <g transform="translate(166 92) rotate(-10)">${ballFace(54)}</g></g></svg>`;
}

/** One emblem per club, drawn in its two inks. */
export function emblem(t: Team, size = 64): string {
  const a = t.c1, b = t.c2, k = '#17131c', w = '#fffdf4';
  const d: Record<string, string> = {
    barnacles: `<path d="M50 14v58M30 34h40M22 56q4 26 28 28 24-2 28-28" fill="none" stroke="${b}" stroke-width="10" stroke-linecap="round"/><circle cx="50" cy="16" r="8" fill="${a}" stroke="${b}" stroke-width="6"/><circle cx="32" cy="70" r="8" fill="${w}" stroke="${k}" stroke-width="3"/><circle cx="68" cy="66" r="6" fill="${w}" stroke="${k}" stroke-width="3"/>`,
    rivets: `<g fill="${b}">${[0, 45, 90, 135].map((r) => `<rect x="42" y="8" width="16" height="84" rx="3" transform="rotate(${r} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="32"/></g><circle cx="50" cy="50" r="19" fill="${w}"/><path d="M50 32q16 16 8 26-2-6-6-8 0 10-8 14-10-10 6-32" fill="${a}" stroke="${k}" stroke-width="2.5"/>`,
    billygoats: `<path d="M34 40Q6 34 14 10q4 16 24 16M66 40Q94 34 86 10 82 26 62 26" fill="${b}" stroke="${k}" stroke-width="3"/><path d="M30 34h40l-8 38-12 16-12-16z" fill="${w}" stroke="${k}" stroke-width="4"/><path d="M36 46l10 4M64 46l-10 4" stroke="${k}" stroke-width="5"/><path d="M44 74h12l-6 20z" fill="${b}"/>`,
    insomniacs: `<path d="M8 50Q50 8 92 50 50 92 8 50z" fill="${w}" stroke="${b}" stroke-width="6"/><circle cx="50" cy="50" r="20" fill="${b}"/><circle cx="50" cy="50" r="9" fill="${k}"/><path d="M20 44l12 4M80 44l-12 4M22 60l10-3M78 60l-10-3" stroke="#e8332c" stroke-width="3"/>`,
    snappers: `<path d="M10 46Q30 12 78 24l12 14-26 8-10-6-6 10-10-6-6 10-10-4z" fill="${b}" stroke="${k}" stroke-width="4"/><path d="M14 58l14 6 8-8 8 8 8-8 10 8 22-4-14 20Q30 92 14 58z" fill="${b}" stroke="${k}" stroke-width="4"/><circle cx="58" cy="30" r="5" fill="${k}"/>`,
    sweettooths: `<path d="M22 26q14-14 28-4 14-10 28 4 8 14-2 30l-8 30q-8 6-10-8l-4-14h-8l-4 14q-2 14-10 8l-8-30q-10-16-2-30z" fill="${w}" stroke="${b}" stroke-width="6"/><circle cx="40" cy="42" r="4" fill="${k}"/><circle cx="60" cy="42" r="4" fill="${k}"/><path d="M40 54q10 8 20 0" fill="none" stroke="${k}" stroke-width="4"/>`,
    tumbleweeds: `<g fill="none" stroke="${b}" stroke-width="5"><circle cx="54" cy="50" r="30"/><path d="M28 42q26-24 50 8M30 64q22 20 46-4M40 24q-10 28 8 54M66 24q12 28-8 54M24 52q30 8 58 0"/></g><path d="M2 34h16M0 50h14M4 66h14" stroke="${w}" stroke-width="6" stroke-linecap="round"/>`,
    pallbearers: `<path d="M34 10h32l14 24-12 56H32L20 34z" fill="${b}" stroke="${k}" stroke-width="4"/><path d="M50 24v44M38 38h24" stroke="${a}" stroke-width="8"/>`,
  };
  return `<svg class="emblem" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="49" fill="${a}"/><g transform="translate(9 9) scale(.82)">${d[t.id]}</g></svg>`;
}
