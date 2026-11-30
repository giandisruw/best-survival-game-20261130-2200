# Embervale — Last Lantern

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/giandisruw/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/giandisruw/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

An original 2D survival game that runs entirely offline in a desktop browser,
from the static files under `game/`. You are Wren, the last lantern-keeper of
Embervale: gather wood, stone, berries and fibre by day, build a campfire, a
shelter and spike fences — and when the sun goes down, the Gloomfangs come
hunting. Survive three nights and see the dawn.

## How to play

- **Move** with `WASD` / arrow keys, or click the ground to walk there.
- **Gather**: stand near a tree, rock, berry bush or grass tuft and hold `E`,
  or click the node. Trees give wood, rocks give stone, bushes give berries,
  tufts give fibre. Spent nodes grow back elsewhere.
- **Build** with keys `1`–`4` (or click the buttons): `1` Campfire (4 wood +
  2 stone) — its light heals you and keeps wolves circling outside it;
  `2` Shelter (6 wood + 4 fibre) — rest beside it to mend wounds faster;
  `3` Spike fence (3 wood) — blocks wolves, and they gnaw it down instead
  of you; `4` Torch (2 wood + 1 fibre) — portable light that holds wolves
  at arm's length. Click a clear spot near you to place a building.
- **Fight back**: `Space` (or click toward a wolf) swings your lantern and
  drives a Gloomfang off. A wolf that gets through bites hard.
- **Eat**: `Q` eats a berry (+30 hunger). Hunger drains all the time; an
  empty belly eats your health.
- `P` pauses, `M` mutes, `Enter` / click starts and restarts.

## Surviving the night

Days last 50 seconds, nights 35. Each night more Gloomfangs hunt (2 on night
one, 3 on night two, 4 on night three), and they are faster after dark. They
will not charge through campfire light, they keep their distance from a lit
torch, and they run from the dawn. Survive the third night to win; fall to
teeth or starvation and the lantern goes out.

## Scoring

Gathering +10, building +50, driving a wolf off +25, each dawn survived
+1000. Your best score is kept in the browser.

## Tested

- `node --check` passes on all eight `game/src/*.js` modules.
- Headless world test (Node, no DOM): the autopilot gathers, builds a campfire,
  shelter and fences, survives all three nights and wins on seed 7
  (score 5505, 208 gathers, 4 builds, 9 wolves repelled).
- Played live in headless Chromium (Playwright): title → Enter → move, hold E
  to gather, Space to swing, zero console errors, zero failed requests.
- Screenshots are real renders of the game's own code (`?shot=day|gather|night|dawn&seed=7`),
  1280×720 JPEG, 45–85 KiB each (cap 256 KiB).
- `MAKEFUN_OUTPUT_DIR=out node main.ts` exits 0 and writes `dossier.json`
  (395,896 bytes, cap 1.5 MiB); running it twice writes byte-identical output.

## How to run

No build step, no network request at run time — serve `game/` with any
static server and open `game/index.html` in desktop Chrome:

```
node serve.ts
# then open http://localhost:8080
```

Screenshot scenes (`?shot=day|gather|night|dawn&seed=7`) are staged by an
autopilot that plays the real rules forward, so every screenshot is a real
render of the game's own code.

## Structure

- `game/index.html` — the page, a full-window canvas
- `game/src/main.js` — boot and the one fixed-step loop
- `game/src/world.js` — rules: gathering, crafting, day/night, wolves, hunger, win/lose
- `game/src/render.js` — drawing: the vale, night lighting, HUD, panels
- `game/src/input.js` — keyboard and pointer input
- `game/src/audio.js` — procedural Web Audio sounds, no audio files
- `game/src/shots.js` — the autopilot that stages the screenshot scenes
- `game/src/config.js` — tuning numbers and palette
- `game/src/random.js` — seeded RNG so worlds and shots repeat
- `main.ts` — the make.fun hand-in program (copies `game/` + `screenshots/`,
  writes `dossier.json`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
