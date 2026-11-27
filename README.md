[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/gamespan88/snowpeak-run/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/gamespan88/snowpeak-run/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

# SNOWPEAK RUN — Alpine Rescue Flying

A 3D alpine rescue flight game. Thread an orange ski-plane through golden
rings in snowy mountain passes at dawn alpenglow, then put it down gently on
a frozen lake strip while the PAPI lights talk you onto the glide.

The valley is one analytic height field: a broad snow valley at ~300 m
ringed by peaks up to 1,300 m, two flyable passes (west and east), a frozen
lake, a village of lit chalets, a working chairlift, ~600 pines, drifting
clouds and falling snow — all procedural, all deterministic.

## Aircraft

- **SKU-1 CEMARA** — bright orange ski-plane with a radial engine, rescue
  cross and skis instead of wheels. Forgiving and sure-footed.
- **JETI-2** — white-and-red alpine jet trainer. Fast, eager, and much less
  forgiving near the stall.

## Sorties

- **S1 · Alpenglow Pass** — 6 rings through the west pass and down over the
  lake at dawn; land eastbound on the FROZEN LAKE STRIP.
- **S2 · Twin Passes** — 8 rings through both passes at midday, 14 kt wind.
- **S3 · Blizzard Rescue** — 5 rings in a blizzard on half fuel; land
  westbound.

## Controls

| Keys | Action |
| --- | --- |
| W / S | Throttle up / down |
| ↑ / ↓ | Pitch |
| ← / → | Bank (turn) |
| A / D | Rudder |
| G | Skis (gear) up / down |
| F | Flaps 0° → 15° → 30° |
| C | Chase / cockpit camera |
| P / Esc | Pause |

Rings pay 150 points, multiplied by your combo streak. Landings are graded
S–C on sink rate, centreline and speed; leftover fuel and a quick run add
bonuses.

## Architecture

- `game/index.html` — shell: WebGL canvas + 1280×720 HUD overlay canvas.
- `game/src/world.js` — analytic `heightAt` terrain, lake strip with live
  PAPI, village, chairlift, pines, clouds, snowfall, three lightings
  (alpenglow / midday / blizzard), and the ring gates.
- `game/src/plane.js` — both aircraft from three.js primitives with canvas
  liveries.
- `game/src/hud.js` — alpine-blue glass instruments: compass with HDG chip,
  analog airspeed/altimeter dials, sector minimap, cockpit dashboard.
- `game/src/screens.js` — hangar menu, results, crashed and paused screens.
- `game/src/main.js` — state machine, arcade flight model (stall, wind,
  fuel, graded landings), cameras and screenshot staging.
- `main.ts` — delivery program: validates the caps, copies `game/` and
  `screenshots/` to `/output`, writes `dossier.json` via the kit's
  `buildDossier`.

## Screenshots

The four screenshots in `screenshots/` are staged scenes of the real game,
selected with URL parameters in `main.js` (`?shot=title|rings|cockpit|complete&seed=7`,
see `shots.json`): the hangar at alpenglow, a banked run at the third ring
in the west pass, a cockpit final to the lake strip with the PAPI reading
two white / two red, and the S-grade results card. Physics is frozen in shot
mode so every capture is deterministic.
