# Ember Cup

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/kertsada-cyber-crime/best-soccer-game-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/kertsada-cyber-crime/best-soccer-game-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete top-down 2D soccer game in the browser, built for the
[make.fun](https://make.fun/bounty/best-soccer-game-20261207-1600) bounty
"Make the best soccer game". No libraries, no network requests, no audio files —
just a canvas, plain ES modules and synthesised WebAudio sound.

**Harbour Lights** (blue) take on **Ember Rovers** (red) in a 5-a-side match:
two 45-minute halves on a clock that runs 00:00 to 90:00, kickoffs, throw-ins,
goal kicks and corners, goal celebrations with a reacting crowd, half-time,
full-time and play again.

## Play

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| J or Z | Pass (hold for a through ball) |
| K or X | Shoot (hold to charge the power bar — the ball rises) |
| Shift | Sprint (drains stamina, recovers while walking) |
| Space | Slide tackle |
| Mouse | Click a teammate to pass, click anywhere else to shoot there |
| P / Esc | Pause · M mute · Enter start / play again |

Passing, pressing, shooting and stamina reward building a move instead of
chasing the ball: the keeper reads the play and dives at shots, the ball
bounces off the posts, and the nearest defender is switched to automatically.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Any static server works — `game/` is plain files and `game/index.html` is the
entry point. Screenshots in `screenshots/` are real renders of the game in
headless Chromium (`?shot=cover|kickoff|goal|fulltime&seed=7` stages each scene
deterministically).

## Layout

- `game/index.html` — the page and its canvas
- `game/src/config.js` — clubs, pitch, tuning, the clock
- `game/src/world.js` — the match: clock, kickoffs, goals, halves, full-time
- `game/src/physics.js` — the ball: rolling, flying, posts, traps
- `game/src/input.js` — keyboard and mouse
- `game/src/ai.js` — teammates, opponents and the keeper
- `game/src/crowd.js` — the stands and the synthesised sounds
- `game/src/render.js` — everything drawn on the canvas
- `game/src/shots.js` — deterministic scenes for screenshots
- `game/src/main.js` — boot and the fixed-step loop
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to `/output`
  and writes `/output/dossier.json` with the vendored make.fun library

## License

MIT — see [LICENSE](LICENSE).
