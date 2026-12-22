import type { Season } from './season';
export interface Settings { music: number; sfx: number; voice: number; reduced: boolean; hints: boolean; quality: 0 | 1 | 2 | 3; mercy: boolean; pace: 0 | 1 | 2 }
export interface Records { games: number; wins: number; longest: number; derby: number; cups: number }
interface Store { settings: Settings; season: Season | null; records: Records; last: { team: string; rival: string; park: string; innings: number; difficulty: 0 | 1 | 2 } }
const KEY = 'rowdyball.v1';
const defaults = (): Store => ({ settings: { music: 0.5, sfx: 0.8, voice: 0.6, reduced: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, hints: true, quality: 3, mercy: true, pace: 0 }, season: null, records: { games: 0, wins: 0, longest: 0, derby: 0, cups: 0 }, last: { team: 'tumbleweeds', rival: 'rivets', park: 'cannery', innings: 3, difficulty: 0 } });
function load(): Store { const d = defaults(); try { const r = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (r) return { settings: { ...d.settings, ...r.settings }, season: r.season?.v === 1 ? r.season : null, records: { ...d.records, ...r.records }, last: { ...d.last, ...r.last } }; } catch { /* private mode or damaged data: play without a save */ } return d; }
export const store = load();
export function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* storage unavailable */ } }
