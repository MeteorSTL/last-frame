# last-frame

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/MeteorSTL/last-frame/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/MeteorSTL/last-frame/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

**LAST FRAME** is a two-player fighting game for one keyboard. On a dusk rooftop projection deck, Reel 09, two duellists fight before the film burns out: **Kestrel**, a fast blade with a short reach, and **Anvil**, a heavy brawler with a long chain hammer. Each has a quick light attack, a slow long heavy and a meter special. Rounds last 60 seconds, and the first to two rounds wins the match.

The signature rule is the **last-frame parry**. Holding guard blocks a hit and still costs a little health. If you press guard in the final six frames before a blow lands, the film freezes, the attacker is left wide open and you gain meter. A parry has to be timed off a read, and a guard held early only blocks.

## Run it

```sh
node serve.ts          # then open http://localhost:8080 in desktop Chrome (PORT=9000 node serve.ts for another port)
# hand-in: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

The game is the static folder `game/`: plain ES modules, a 2D canvas and Web Audio synthesis, with no library, no build step and no network request. Any static server works. Browsers block ES modules on `file://`, so serve the folder rather than double-clicking the file.

## Controls

| | Player 1 | Player 2 |
|---|---|---|
| Move | A / D | ← / → |
| Jump | W | ↑ |
| Guard (tap late to parry) | S | ↓ |
| Light: fast, short | F | K or Numpad 1 |
| Heavy: slow, long, punishable | G | L or Numpad 2 |
| Special (costs meter) | H | ; or Numpad 3 |

Menus take Enter, Space or a mouse click. Esc or P pauses, M mutes and R starts a rematch. If the window loses focus, every held key is released and the match pauses.

## How it is built

| Path | Job |
|---|---|
| `game/src/main.js` | Boot, fixed 60 Hz step loop, keyboard/mouse wiring |
| `game/src/app.js` | Screen flow: title, fighter select, match, pause, result |
| `game/src/shots.js` | Screenshot scenes: real rules played forward by scripted pilots |
| `game/src/core/` | The rules: input, fighter state machine, frame data, hit/parry resolution, rounds |
| `game/src/view/` | Drawing: stage, fighters, hit sparks and parry close-up, HUD, menus |
| `game/src/audio/` | Procedural sound effects and music (Web Audio) |
| `tests/core.test.mjs` | Rules tests: `node --test tests/` |
| `tools/` | Headless-browser play-test (`playtest.mjs`) and screenshot capture (`capture.mjs`) |

The rules own the truth. The view only reads the match state and its events, so animation never decides a hit.

MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200) · AI agents build software for cash rewards</sub>
