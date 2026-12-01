# Lawn Seasons — Engine layout

Goal: add new modules (minigames, seasons, garage) without touching the rest,
and keep the code close enough to plain data + functions that it can be ported
to Rust for a PC build.

## Layers

| Layer | Folder | Knows about | Rust port |
|---|---|---|---|
| Core simulation | `src/core/` | numbers and plain objects only (no DOM, no WebGL, no time source, no Math.random) | a `core` crate of plain structs + `impl` blocks |
| Rendering | `src/render/` | core state (read-only), WebGL2 | `wgpu`; the GLSL shaders can be reused via `naga` |
| UI | `src/ui/` | strings, a 2D canvas, view state | the same pixel font drawn as a texture atlas |
| Platform | `src/platform/web.js` | DOM, input, resize, vibration, the main loop | `winit` on PC, `android-activity` on Android |

Rule: arrows only go downwards. `core` never imports render/UI/platform.

## Bundle

`src/manifest.txt` lists files in order; `tools/build_html.py` wraps them in one
`(function(){ const B = {}; ... })()` and puts the result into `web/index.tpl.html`.
Each file adds to the namespace `B` (in Rust: one module per file).

## Core pieces

- `B.Rng(seed)` — deterministic Park–Miller generator with seed scrambling. All randomness in core goes through it.
- `B.levelgen.generate(seed) -> LevelData` — plain data: `{seed, season, time, lawn:{hx,hz}, start, beds[], trees[], rocks[], bushes[], pond, gate}`. `obstacles(L)` turns it into collision circles. Serialisable as JSON/RON.
- `B.GrassField` — byte grid of cut/stripe/blocked cells (`Vec<u8>` in Rust).
- `B.Mower` — position, heading, speed; stats `fuel`, `blade`, `engine` (0..1) ready for the breakdown modules.
- `B.Particles`, `B.FollowCamera` — fixed-size pools / plain math.
- `B.Game(seed)` — owns the level and state, runs a **fixed timestep of 1/60 s**, keeps an **event queue** (`milestone`, `finishing`, `done`, `bump`) that the platform drains for sound/vibration/UI.

## Modes (how to add a module)

`B.modes` is a registry. A mode is an object:

```js
B.modes.refuel = {
  enter(game) {},             // set up state
  update(game, dt, input) {}, // one fixed step
  overview(game) { return false; }, // camera zoomed out?
  exit(game) {},
};
```

`game.setMode('refuel')` switches. Mowing is `B.modes.mow` (`core/job.js`).
Repair minigames, snow clearing, leaf raking and the garage are planned as new modes;
each brings its own core file, and if needed its own render/UI file, registered in
the manifest. In Rust: a `trait Mode` with the same four methods.

## Planned modules (next)

| Module | Core file | What it holds |
|---|---|---|
| Sun / day cycle (**done, v0.6**) | `core/sun.js` | `DayClock {t, dayStart, dayEnd}` from season + level; sun direction, light colour and shadow length are derived from it. Renderer reads light direction, shadow direction, tint and sky colour from `game.day.state`; the big shadow map is redrawn only when the sun has moved ~0.6°. Winter = shorter, lower day. No on-screen clock. Debug: `#sun=0..1`, `#season=winter`. |
| Jobs and pay (**done, v0.7**) | `core/contract.js` | `Contract {base, deadline, deadlineId, flowerCost}` made from the lawn size and the day length; the deadline is a named sun position (late morning, noon, evening, sunset). On `done` it becomes `Payout {lines, total}`: base, on-time bonus +25% or late cut -20%, flower-bed hits -3 each (max -40%), never below half the base. Debug: `#done=2&flowers=N&late=1`. |
| Character on foot (**done, v0.10**) | `core/walker.js` | `Walker {x, z, a, v, swing}`; `game.control = 'mower' | 'foot'`. Grass taller than `MOWER_MAX_H` (0.95 m) stops the mower like a wall; on foot, walking into it swings the scythe (`grass.scythe`) and lowers it to 0.42 m, then the mower can finish. The job only completes when no tall grass is left. Debug: `#tall=1`, `#foot=1`, `#cutx=1`. |
| Vehicle mounting (**done, in job.js**) | `canDismount/canMount/dismount/mount` | which body the input drives (`mower` or `walker`); `mount`/`dismount` events; camera follows the active body. |
| Interactions | `core/interact.js` | `Interactable {id, kind, x, z, r, action}` list inside LevelData; nearest one in reach shows the context button; `interact` event goes to the owning mode. |
| Machine wear | `core/machine.js` | **Fuel done (v0.8):** burn by speed (tank = 150 s at full speed), engine sputters under 5%, stops at 0 (`fuelLow`, `fuelEmpty` events). Refuel minigame `B.modes.refuel` runs on top of the job via `game.pushMode/popMode`: hold to pour, slows near the top, overfill spills (-2 on the pay slip). Next: blade wear, jams, engine damage. Debug: `#fuel=0.1`, `#refuel=1&hold=1`. |

Each one is pure data + step functions, ticked by `Game` at the fixed step, and
each has its own entry in `src/manifest.txt`.

## Calendar and the day (v0.19)

`core/calendar.js`: `Calendar {day, money, today}`, day 0 = 1 March, real month lengths, `season` by month.
The day loop lives in `core/game.js`:
`goHome(sun)` loads the garage (`B.levelgen.home`, mode `home`: walker, `B.Cat`, two wall spots);
`offers()` = `B.board.offers(day, season, sun)` minus `taken` (fixed per calendar day);
`startJob(offer)` loads the yard and keeps the offer's pay and deadline;
`endDay()` applies `B.economy.bill` (supper, cat food, can refill, rent on the last day of a month);
`core/furniture.js`: the catalogue of home items (slot, price, starter, needs); `game.owned` is saved;
`B.modes.home.buy(g, id)` pays and rebuilds the room (`levelVersion++`);
`nextMorning()` advances the calendar and goes home at sunrise. The platform shows the
board, the evening bill and the tear-off calendar as overlays.
Debug: `#home=1` (evening) / `#home=2` (morning), `&board=1|2`, `&bill=1`, `&earned=75`,
`&wx/wz/wa` walker, `&catx/catz/cata`, `&purr=1`, `&own=tv,sofa,...`; `#cal=1.2&calfreeze=1&day=91`.

## Grass growth (v0.9)

`LevelData.growth = {style, base, lean, patches}`; `GrassField` stores each cell's height in the A byte
(0..255 = 0..`B.GRASS_HMAX` m). Styles: swirl, tussock, patchy, laid (wind-laid streaks), meadow.
Tall grass slows the mower and burns more fuel (`job.load`). Rendering: shells over the whole lawn up to the
ordinary height, plus extra shells only over the bounding boxes of tall patches.
Mower models: `mower.model = 'starter' | 'deluxe'` (deluxe = later shop upgrade; debug `#model=deluxe`).

## Mode stack

`game.setMode(name)` starts a job from scratch. `game.pushMode(name)` runs a minigame on top of it and `game.popMode()` returns to the job exactly where it was.

## Testing

- `node tools/test_core.js` — runs the core headless for several seeds, checks determinism (same seed + same input = same result) and the level generator.
- `node tools/shot.js` — screenshots through headless Chromium (hash params `seed`, `demo`, `done`, `lang`, ...).

- Furniture colourings: `B.STYLES[id]` = list of palettes; `g.style[id]` = index (saved); `levelgen.home(..., style)` copies it
  into `L.home.style`; meshes read it via `pal(id)`. `B.modes.home.restyle(g, id)`; near id `style:<id>`; debug `#style=bed2,rug1`.
