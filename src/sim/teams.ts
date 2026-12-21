import type { HatKind, Player, PitchId, Pos, Team } from './types';

const P: Record<string, PitchId[]> = {
  a: ['heater', 'skidder', 'molasses', 'hook'],
  b: ['heater', 'anvil', 'trapdoor', 'skidder'],
  c: ['heater', 'hook', 'moth', 'molasses'],
  d: ['heater', 'trapdoor', 'hook', 'anvil'],
  e: ['heater', 'moth', 'skidder', 'trapdoor'],
};

// name | pos | bats throws | contact power speed glove arm brawn [| heat junk control mix]
function player(row: string, i: number): Player {
  const [name, pos, bt, nums, pitch] = row.split('|').map((s) => s.trim());
  const [con, pow, spd, glv, arm, brn] = nums.split(' ').map(Number);
  const pp = pitch ? pitch.split(' ') : ['4', '3', '4', 'a'];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return {
    name, pos: pos as Pos, bat: bt[0] as 'L' | 'R', arm_: bt[1] as 'L' | 'R', con, pow, spd, glv, arm, brn,
    heat: +pp[0], junk: +pp[1], ctl: +pp[2], pitches: P[pp[3]],
    look: {
      h: 0.9 + ((h >>> 3) % 10) * 0.018 + brn * 0.008 - spd * 0.004, w: 0.86 + brn * 0.032 + pow * 0.012,
      skin: (h >>> 7) % 6, hair: (h >>> 11) % 6, beard: ((h >>> 15) + i) % 3 === 0,
    },
  };
}

function team(id: string, city: string, name: string, abbr: string, park: string, hat: HatKind, colors: string,
  motto: string, blurb: string, rows: string[]): Team {
  const all = rows.map(player);
  const [c1, c2, c3] = colors.split(' ');
  const lineup = all.slice(0, 9);
  const avg = (k: 'con' | 'pow' | 'spd' | 'glv' | 'arm') => lineup.reduce((s, p) => s + p[k], 0) / 9;
  const sp = lineup.find((p) => p.pos === 'P')!;
  const r = (v: number) => Math.round(v * 10) / 10;
  return {
    id, city, name, abbr, park, hat, c1, c2, c3, motto, blurb, lineup, reliever: all[9],
    ratings: { bat: r(avg('con')), pow: r(avg('pow')), run: r(avg('spd')), field: r((avg('glv') + avg('arm')) / 2), pitch: r((sp.heat + sp.junk + sp.ctl) / 3) },
  };
}

export const TEAMS: Team[] = [
  team('barnacles', 'Port Grumble', 'Barnacles', 'PGB', 'cannery', 'sailor', '#1f7a78 #f2a33a #f6ead0',
    'Hard to scrape off.', 'Dock workers with forearms like bollards. Slow as a tide, hit like a barge.', [
      'Skiff Lafferty|CF|LR|7 4 8 7 6 4', 'Dot Bilgewater|2B|RR|7 5 6 7 5 5', 'Barge Mulgrew|1B|LL|5 10 2 5 5 10',
      'Anchor Pell|LF|RR|6 9 3 4 7 9', 'Winch Okonkwo|3B|RR|6 8 4 6 8 8', 'Mags Tidewell|RF|LL|6 7 5 6 7 6',
      'Kelp Dunning|SS|RR|6 4 6 8 7 5', 'Chowder Boone|C|RR|5 7 2 7 7 9', 'Gaff Rooney|P|RR|3 4 3 5 7 7|7 5 6 b',
      'Old Fathom|P|LL|2 2 2 4 5 5|4 8 7 c']),
  team('rivets', 'Smeltville', 'Hot Rivets', 'SHR', 'crucible', 'goggles', '#c8402b #2c2a33 #e9dcc4',
    'We were told to take a break. We broke it.', 'A foundry night shift that swings everything like a sledge.', [
      'Sparky Vance|SS|RR|7 5 7 7 7 5', 'Clink Moreau|2B|LR|7 5 6 6 6 6', 'Forge Abernathy|3B|RR|7 9 4 6 8 9',
      'Big Ingot|1B|RR|5 10 2 4 6 10', 'Tongs McGarrigle|LF|LL|6 8 5 5 7 7', 'Bess Hammerlin|C|RR|6 8 3 7 8 8',
      'Slag Petrov|RF|RR|5 7 5 5 8 7', 'Cinder Holloway|CF|LR|6 4 8 7 6 4', 'Furnace Tully|P|RR|3 6 3 4 9 9|10 4 4 b',
      'Ember Quill|P|LL|3 2 5 6 6 4|6 7 6 a']),
  team('billygoats', 'Cragtop', 'Billygoats', 'CBG', 'shelf', 'horns', '#e8d9a8 #5a3a74 #5a3a74',
    'Go around? Never heard of it.', 'Mountain folk who settle arguments, and close plays, with their foreheads.', [
      'Nimble Ferrant|CF|LL|7 5 9 8 6 7', 'Butte Harkness|SS|RR|6 5 7 8 8 8', 'Rocky Umbridge|3B|RR|6 7 5 7 8 10',
      'Ram Castellan|C|RR|5 8 4 8 8 10', 'Juniper Stout|1B|LL|6 8 4 7 6 9', 'Scree Dalloway|RF|RR|6 6 7 7 8 7',
      'Ledge Tomlin|LF|LR|6 6 6 7 7 8', 'Pebble Voss|2B|RR|7 3 8 8 6 7', 'Avalanche Kerr|P|RR|3 5 4 7 8 9|8 5 5 d',
      'Summit Grady|P|LL|3 3 4 6 6 7|6 6 6 a']),
  team('insomniacs', 'Neon Heights', 'Insomniacs', 'NHI', 'rooftop', 'nightcap', '#2a2358 #ff5fa2 #8ff0d2',
    'Sleep is for the visiting team.', 'Have not blinked since Tuesday. Terrifying reflexes, questionable decisions.', [
      'Zip Calloway|CF|LL|7 4 10 7 5 3', 'Espresso Finch|SS|RR|8 4 9 7 7 3', 'Twitch Delacroix|2B|LR|9 5 8 7 5 4',
      'Neon Vasquez|RF|LL|8 7 7 6 7 5', 'Moth Applegate|LF|RR|7 7 7 5 6 5', 'Static Wren|3B|RR|7 6 6 6 7 5',
      'Marquee Jones|1B|LL|6 8 4 5 5 7', 'Midnight Osei|C|RR|6 5 5 7 7 6', 'Flicker Bram|P|LL|4 2 7 6 6 3|6 9 5 e',
      'Snooze Kowalski|P|RR|2 3 3 4 7 6|8 5 4 c']),
  team('snappers', 'Swampkettle', 'Snappers', 'SKS', 'bog', 'snapper', '#6f8f2f #f4d35e #3d2f2a',
    'Mind the toes.', 'Raised on bog water and grudges. Their pitcher has never thrown one straight.', [
      'Minnow Thibault|2B|LR|8 3 8 7 5 4', 'Cricket Labelle|CF|RR|7 5 8 7 6 5', 'Muckle Dupree|LF|RR|6 8 4 5 7 9',
      'Gator Annie|1B|LL|7 9 3 5 6 9', 'Sump Guidry|C|RR|6 7 3 8 7 8', 'Fen Whitlock|3B|RR|6 6 5 7 7 7',
      'Leech Barlow|RF|LL|7 6 6 6 6 6', 'Reed Picou|SS|RR|6 3 7 8 7 4', 'Hex Boudreau|P|RR|3 3 4 7 6 6|5 10 7 c',
      'Toad Merriweather|P|LL|3 4 2 5 6 8|6 8 5 d']),
  team('sweettooths', 'Molasses Falls', 'Sweet Tooths', 'MFT', 'cannery', 'sprinkle', '#f28bb1 #6b3a2a #fff1dc',
    'Nice until about the second inning.', 'Bakers and candy pullers. Every one of them can put the barrel on it.', [
      'Taffy Lindqvist|SS|LR|9 4 7 7 6 4', 'Nougat Reyes|2B|RR|9 4 6 7 5 5', 'Brittle Cho|CF|LL|8 6 7 6 6 3',
      'Fudge Armitage|1B|RR|8 9 2 4 5 9', 'Cobbler Haines|3B|RR|8 7 4 6 7 7', 'Praline Dubois|LF|LL|8 6 5 5 6 5',
      'Jawbreaker Sims|C|RR|6 8 3 6 8 10', 'Custard Bligh|RF|LR|7 6 5 5 7 6', 'Licorice Webb|P|RR|5 3 4 6 6 5|6 7 8 a',
      'Humbug Tate|P|LL|4 3 3 5 5 6|5 6 7 c']),
  team('tumbleweeds', 'Dusty Gulch', 'Tumbleweeds', 'DGT', 'shelf', 'brim', '#d98b3a #1f4e6b #fbeed2',
    'Gone before you called it.', 'They steal second, then third, then your wallet. Do not blink.', [
      'Skitter Boggs|CF|LL|7 3 10 8 6 3', 'Dash Pemberton|SS|RR|7 4 10 7 7 4', 'Gully Marsh|LF|LL|7 6 9 7 6 5',
      'Prairie Moss|RF|RR|7 7 8 6 7 6', 'Cactus Bell|1B|RR|6 8 6 6 5 7', 'Rattle Quigley|3B|RR|6 6 8 6 8 6',
      'Whistle Trask|2B|LR|7 3 9 8 6 3', 'Saddle Crane|C|RR|6 5 6 7 8 7', 'Sundown Pike|P|LL|4 3 7 7 7 4|7 6 7 a',
      'Dustup Farley|P|RR|3 4 6 5 7 6|7 6 4 e']),
  team('pallbearers', 'Old Mortar', 'Pallbearers', 'OMP', 'bog', 'tophat', '#4a4458 #c9b8e8 #1d1a24',
    'We will carry you out.', 'Quiet. Polite. Impeccable gloves. Nobody has ever stolen home on them twice.', [
      'Ash Wetherby|CF|RR|7 4 7 9 7 4', 'Crypt Holloran|SS|LR|7 4 7 10 8 5', 'Tombs Galloway|1B|LL|6 9 3 7 6 9',
      'Marrow Finch|3B|RR|6 8 4 8 9 8', 'Dirge Santoro|RF|LL|6 7 5 8 8 6', 'Velvet Crane|LF|RR|7 6 5 8 7 5',
      'Mourna Pike|2B|RR|7 4 6 9 7 4', 'Granite Ode|C|RR|5 6 2 9 9 9', 'Grim Ledbetter|P|RR|3 4 3 8 8 7|8 8 8 d',
      'Epitaph Moss|P|LL|2 2 3 7 6 5|6 8 7 c']),
];

export const teamById = (id: string): Team => TEAMS.find((t) => t.id === id) ?? TEAMS[0];

export const PITCH_INFO: Record<PitchId, { name: string; short: string; time: number; bx: number; by: number; k: number; desc: string }> = {
  heater: { name: 'Heater', short: 'HEAT', time: 1, bx: 0, by: 0.1, k: 2, desc: 'Straight and rude' },
  hook: { name: 'Hook', short: 'HOOK', time: 1.32, bx: -0.3, by: -0.85, k: 2.4, desc: 'Big slow drop' },
  skidder: { name: 'Skidder', short: 'SKID', time: 1.12, bx: 0.7, by: -0.12, k: 3.2, desc: 'Darts sideways' },
  molasses: { name: 'Molasses', short: 'SLOW', time: 1.5, bx: -0.08, by: -0.2, k: 2, desc: 'Looks fast, is not' },
  anvil: { name: 'Anvil', short: 'ANVL', time: 1.06, bx: -0.18, by: -0.5, k: 4.5, desc: 'Fast, sinks late' },
  moth: { name: 'Moth', short: 'MOTH', time: 1.42, bx: 0, by: -0.2, k: 2, desc: 'Flutters about' },
  trapdoor: { name: 'Trapdoor', short: 'TRAP', time: 1.16, bx: 0, by: -0.75, k: 6, desc: 'Falls off the table' },
};
