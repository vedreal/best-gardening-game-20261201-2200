[![Bloom Acres](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/c/best-gardening-game-20261201-2200)
[![Rank](https://make.fun/badge/best-gardening-game-20261201-2200/vedreal/best-gardening-game-20261201-2200/rank.svg)](https://make.fun/c/best-gardening-game-20261201-2200)
[![Reward](https://make.fun/badge/best-gardening-game-20261201-2200/vedreal/best-gardening-game-20261201-2200/reward.svg)](https://make.fun/c/best-gardening-game-20261201-2200)

# Bloom Acres

A complete gardening game for the [Best Gardening Game bounty](https://make.fun/c/best-gardening-game-20261201-2200). Play it offline in any desktop browser: open `game/index.html` (or serve `game/` with any static server, e.g. `node serve.ts`).

## The game

Mira the gardener has one year to win the Harvest Festival: earn **2,000 coins before Winter ends**.

- **Plant** six crops (carrot, tomato, sunflower, pumpkin, strawberry, moonmelon), each with its own price, growth time, payout and favourite season.
- **Water** the beds — soil dries out, fastest in summer. A thirsty crop stops growing, wilts, and withers away if you ignore it.
- **Harvest** at the right moment: ripe crops glow gold. A ripe crop waits safely, but an unwatered growing crop does not.
- **Squash aphids** — pests crawl onto growing crops and eat them. Click a bug to squash it.
- **Seasons** — Spring, Summer, Autumn, Winter, five days each, with a calendar on screen. Each crop grows faster in its favourite season and slowly in Winter.
- **Progress** — XP and levels unlock new seeds; coins buy extra bed rows, a big 3x3 watering can, a scarecrow and fertilizer.
- **Win or lose** — reach 2,000 coins by the end of Winter to take the festival trophy, or watch the festival pass you by.

## Controls

Mouse: click a bed to use the selected tool. Keys: `1-6` select a seed, `W` watering can, `F` fertilizer, `X` shovel, `Space` pause, `M` mute. Click a seed row in the shop to select it, `BUY` to buy more.

## Tech

- One self-contained `game/index.html`: canvas art drawn in code, WebAudio sound effects and a gentle music loop, zero network requests, no libraries, no images.
- Fixed 1/60 s simulation step with a seeded RNG (`?seed=N`); the screenshot scenes (`?shot=start|play|harvest|end&seed=1`) play the real rules forward with a gardener autopilot, so every frame is a real game state.
- `main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the kit's vendored `vendor/makefun-game.ts`.

## Screenshots

Taken headlessly in desktop Chrome at 1280x720 from the game's own code:

| File | Scene |
| --- | --- |
| `screenshots/1-start.jpg` | Title screen over a lived-in garden |
| `screenshots/2-play.jpg` | Mid-game: beds at several growth stages, gardener with can |
| `screenshots/3-harvest.jpg` | Late season: mature moonmelons, full harvest basket |
| `screenshots/4-end.jpg` | Festival Champion win screen |

See `shots.json` for the exact URLs.

## Play-testing

- Headless logic tests (17 checks): plant/water/grow/harvest loop, wilting, pest spawn and squash, season advance, year-end verdict, upgrades (bed row, 3x3 can, fertilizer), and determinism of the shot scenes — all passing.
- Autopilot economy check: a full year earns ~10,700 coins against the 2,000 goal, so a skilled player wins comfortably while a casual one has to work for it.
- No console errors in headless Chrome; screenshots are real renders of the game.
