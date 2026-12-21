# Rowdyball design brief

## Goal

A fast, loud, funny arcade baseball game that opens from a link and is fun within 30 seconds.
It should bring back the feeling of early-2000s extreme arcade sports games: baseball rules at
double speed, with contact, showboating and absurd power.

## Originality (hard requirement)

The genre and its feel are the inspiration. The content is ours. Rowdyball is not a clone or remake.

- Own name, logo, teams, cities, players, stadiums, art style, UI, music, sound effects and announcer lines.
- No MLB, Midway or SlugFest names, logos, uniforms, rosters, likenesses, screen layouts, audio or catchphrases,
  and no thinly altered versions of them. Do not trace, sample or recreate the original's assets or screens.
- Do not mention those brands in the game, its page metadata or the README.
- Draw and synthesize assets in the repo, or use CC0 assets with the source recorded in CREDITS.md.

## Must have

1. **Batting**: aim, timing, contact and power swings, bunts. Timing and aim visibly decide the result.
2. **Pitching**: several pitches with distinct movement, aiming, and a risky brushback option with a real cost.
3. **Fielding and throwing**: automatic player selection, manual movement, a throw button for each base,
   dives and wall catches.
4. **Baserunning**: advance, retreat, steal, and cartoon collisions between runners and fielders that can jar
   the ball loose. Slapstick, no gore.
5. **A boost meter** spent on faster running, harder swings and nastier pitches, earned through good and
   stylish play.
6. **A hot-streak state** with its own original name, look and rules, for a player or team on a roll.
7. **Correct baseball rules**: balls, strikes, fouls, force outs, tag-ups, double plays, walks, home runs,
   innings, extra innings, walk-offs. A mercy rule is optional.
8. **Teams**: at least 8 original teams with distinct colors, ratings and personalities, and named fictional
   players with visible stat differences.
9. **Stadiums**: at least 3 original parks whose shape or quirks change play.
10. **Modes**: quick game (3, 6 or 9 innings), local two-player, home run contest, and a short season or
    tournament saved in the browser.
11. **CPU opponent** with three difficulty levels that plays a believable, beatable game.
12. **Presentation**: a strong original look, readable ball flight, dynamic cameras, hit-stop, screen shake,
    crowd reactions, home run celebrations, original music and sound, and short announcer callouts.
13. **Controls**: keyboard and gamepad, plus usable touch controls on phones. A quick how-to-play and a
    practice mode. Pause, volume, and a reduced-motion setting.

## Technical

- Static client-side app that runs on GitHub Pages at `/rowdyball/`. No backend, accounts, keys or trackers.
- 60 fps on a mid-range laptop with integrated graphics, and playable on a recent phone.
- First load under about 10 MB. Loads in current Chrome, Edge, Firefox and Safari.
- Keep the rules engine separate from rendering, deterministic from a seed, and covered by tests.

## Done means

- A full game can be played from the title screen to the final score, in every mode, without getting stuck.
- Many simulated CPU-versus-CPU games finish with legal states and arcade-like but sane scores.
- It is deployed, and the public URL has been played in a real browser.
- Someone who has never seen it can get a hit in their first inning.
