# Rowdyball

Rowdyball is an original arcade baseball game that runs in your browser. It has eight clubs, five strange parks, dirty tricks and very little umpiring.

**[Play it here](https://travissaylor.github.io/rowdyball/)**. There is nothing to install and no account to make.

![A batter lines up a pitch at The Cannery](docs/batting.png)

![A home run is robbed at the wall at Kettle Bog](docs/robbed.png)

## Modes

| Mode | What you do |
| --- | --- |
| Play ball | Play 3, 6 or 9 innings against the computer on one of three difficulty levels. |
| Two rowdies | Play a friend on the same computer. |
| Fence party | Win a home run contest. Seven misses end your turn. |
| Barnstorm tour | Play each rival once, then a final. Your browser saves the tour after every game. |
| The cage | Practice hitting, pitching or fielding. |

## Controls

The four action buttons sit in a diamond, and each one also stands for a base: bottom is home, right is first, top is second and left is third.

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Aim or move | WASD or arrow keys | Left stick or D-pad |
| Swing, first pitch, throw home | K | A |
| Power swing, second pitch, throw to first | L | B |
| Bunt, third pitch, throw to third | J | X |
| Call your shot, fourth pitch, throw to second | I | Y |
| Spend Mischief on a stronger swing, pitch, sprint or throw | Shift | RT or LT |
| Steal, brushback, dive, leap, smart throw or send all runners | E | RB |
| Duck, pick off, switch fielder or call runners back | Q | LB |
| Pause | Esc or P | Start |

Space swings, throws the first pitch, dives, or throws to the best base once you hold the ball, depending on the moment. On a phone or tablet, use the stick and the labeled buttons on the screen.

When two people share a keyboard, player 1 uses WASD, T F G H, E, Q, left Shift and Space. Player 2 uses the arrow keys, I J K L, O, U, right Shift and Enter. Gamepads replace those keys: a single gamepad goes to player 2.

To get your first hit, slide the round sight onto the red dot, then press K just before the red ring closes. The sight stays where you leave it.

The ball moves at a steady pace by default. For a faster game, change **Game speed** in Settings to Quick or Frantic. **How to play** on the title screen covers the rest.

## Run it on your computer

You need Node.js 26.

```sh
npm install
npm run dev
```

Open the address that Vite prints. It ends in `/rowdyball/`.

| Command | What it does |
| --- | --- |
| `npm run build` | Checks the types and writes the site to `dist/`. |
| `npm run preview` | Serves the built site. |
| `npm test` | Runs the engine, rules and content tests. |
| `npm run soak -- 90` | Plays 90 seeded computer games, checks each step for illegal baseball and prints the averages. |
| `npx vite-node tools/people.ts 40` | Estimates how novice, average and good players fare on each difficulty level. |

## How the code is laid out

- `src/sim/` is the game itself: rules, ball flight, fielding, running and the computer players. It never touches the page, it advances 60 steps a second, and the same seed and inputs always give the same game.
- `src/render/` draws the simulation with Three.js. `body.ts` sculpts the players and their hats, `figures.ts` poses them, and `stadium.ts` builds the parks.
- `src/audio/` synthesizes every sound and song while you play.
- `src/ui/` holds the menus, the scoreboard and the announcer's lines.
- `src/input/` turns the keyboard, gamepads and touch into the same set of buttons that the computer players use.

To drive a game from the browser console, add `?debug` to the address. `tools/browser-bot.js` uses that to play whole games through real key presses.

Merging to `main` publishes the site to GitHub Pages. [CREDITS.md](CREDITS.md) lists where everything came from, and [BRIEF.md](BRIEF.md) is the original design brief.
