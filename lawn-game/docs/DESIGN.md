# Biçin — Game Design Document

Working title: **Biçin** ("mow!" in Azerbaijani). Status: prototype 0.5, procedurally generated lawns.
Platforms: Android first; PC later (the engine is being structured so it can be
ported to Rust, see `ENGINE.md`).

## 1. Pitch

A cozy, hand-painted job simulator. You are a gardener with a small ride-on mower,
taking paid jobs around a little town through the seasons: mowing lawns in summer,
raking leaves in autumn, clearing snow in winter, sometimes working at night.
You earn money, keep your machine running, upgrade it, and come home to a warm
garage and a tuxedo cat.

The world looks like a living painting: Monet's warm light and broken colour,
Van Gogh's flowing, swirling brushstrokes, pixel-sized marks painted into every
surface, wind rolling over grass and leaves in waves, all on a faint canvas weave.

## 2. Pillars

1. **Cozy work.** Satisfying, readable tasks. Pressure exists but is gentle and fair.
2. **A living painting.** Every scene should be pleasant to just look at.
3. **Your machine, your home.** Care for the mower, the garage and the cat.
4. **Simple to play.** Drag anywhere to drive; big readable UI; works on cheap phones.

## 3. Core loop

```
Garage (morning/evening)
  -> pick a job from the board (client, place, pay, soft deadline, notes)
  -> drive the job: mow / rake / clear snow; handle breakdowns with repair minigames
  -> client reviews: pay, bonuses, deductions
  -> back to the garage: buy fuel, parts, upgrades, cat food and toys
  -> next day / next season
```

## 4. Jobs (missions)

Each job is a data file: map, task type, pay, deadline, client rules, hazards, time of day, season.

**Task types (planned)**
- Mowing (prototype exists): cut all grass in the marked area. Stripes and clippings, auto-finish of the last few tufts.
- Leaf raking / blowing (autumn).
- Snow clearing (winter): plough or blow snow off paths and driveways.
- Night jobs: same tasks under lamplight and moonlight; one signature night level inspired by *The Starry Night* (swirling sky, village lights, cypress).
- More minigames later (hedge trimming, watering, cleaning a pond, etc.).

**Pay**
- Base pay for finishing.
- On-time bonus.
- Quality bonus (clean stripes, nothing missed).
- Deductions: missed areas, late finish, damaged property (flowers, garden gnomes, fences), driving over flower beds.
- A failed job pays a reduced amount; it never wipes out the player's savings.

## 5. Machine and repair minigames

The mower has simple, visible stats:

| Stat | What happens | Fix (minigame) |
|---|---|---|
| Fuel | Runs out over time; mower coughs and stops | Refuel from a can: tilt and pour without spilling |
| Blade sharpness | Dull blades leave uneven, uncut patches | Sharpen: rhythm/drag minigame on a whetstone |
| Blade jam | Thick grass, branches or stones jam the blade | Clear it: tap out the twigs/stones in order |
| Engine health | Hitting a rock or a tree damages the engine; heavy damage stalls it | Repair: swap or tighten parts, a short puzzle |

Rules: warnings come early and clearly (sputter sound, smoke puff, icon). Breakdowns
pause the driving and open the repair minigame; the player always can fix things on
the spot. Upgrades reduce how often things break.

## 6. Garage (home base)

A cozy, warm-lit garage between jobs.
- Job board with today's offers.
- Workbench: upgrades and parts (bigger tank, sharper/stronger blades, bumper, engine, wider deck, lights for night jobs, snow plough attachment, leaf collector).
- Shop shelf: fuel, spare parts, cat food, cat toys.
- Decorations bought with savings (lamps, plants, posters, radio).

## 7. The cat

A tuxedo cat lives in the garage. It is a pet, not a companion on jobs.
- Needs feeding; a hungry cat looks sad and meows, never dies or runs away.
- Toys can be bought; the cat plays with them, sleeps on the mower seat, rubs against legs.
- Petting the cat is always available. Pure comfort, no stats penalty for the player.

## 8. Seasons, days and nights

- Seasons cycle: spring, summer (mowing), autumn (leaves), winter (snow).
- Each season changes the palette, weather and job types.
- Day and night missions; night uses lamps and moonlight; mower lights become an upgrade.
- Signature level: a night village job inspired by *The Starry Night*.

## 9. Procedural levels

Every job map is generated from a number (the *seed*). The same seed always
gives the same map on every device and on PC, so a job can be shared or replayed.

- Generator: `core/levelgen.js`, `generate(seed) -> LevelData` (plain data, no graphics).
- LevelData today: lawn size, start position, flower beds (centre or mirrored pair),
  lawn trees (mirrored pair), rocks, pond, woods and bushes around, gate in the fence,
  plus `season` and `time` fields reserved for later.
- Layouts stay calm and symmetric where it matters (beds and lawn trees are mirrored);
  hazards (rocks) never spawn next to the start.
- Prototype: the "Next" button on the result card loads the next seed.
- Later: generator parameters per season (leaves, snow, paths and driveways),
  per time of day (lamps, lit windows), per client (gnomes, fragile flowers),
  and difficulty growing with progression. Hand-made signature levels (the
  *Starry Night* job) are LevelData files that bypass the generator.

## 10. Visual direction (agreed so far)

- 3D geometry with pixel-sized marks painted into materials, not a screen pixel filter.
- Monet palette: warm yellow light, lilac/violet shadows, broken colour dabs.
- Van Gogh flow: brushstrokes follow swirling flow fields; gusts of wind travel as waves.
- Canvas weave over everything; water calmer than foliage; foliage the richest.
- Pixel UI font (Press Start 2P, OFL) with Azerbaijani letters, dark navy panels, ochre buttons.

## 11. Controls and accessibility

- Drag anywhere to drive (floating joystick); keyboard/gamepad on PC.
- Big UI, no pinch-zoom, no tiny targets. Language follows the system (az/ru/en).
- Must run on low-end phones (reference: Redmi 8); automatic quality steps.

## 12. Monetization (to decide)

Follows the studio rules: no forced ads; any ads only when the player opts in;
premium options later.

## 13. Open questions

1. **Deadlines vs. "no stress" rule.** The studio rule so far: no visible ticking
   timer during play. Paid jobs need a deadline. Proposal: a *soft* deadline shown
   as the sun moving across the sky, or "the client comes home at 18:00" on a small
   clock icon, never a countdown. Late = smaller pay, never instant failure.
2. How harsh should deductions be (flowers, gnomes)? Proposal: visible, but small.
3. Does the cat ever appear outside the garage (e.g. a photo on the HUD)?
4. Progression length: how many jobs per season, how many seasons per year of play.
5. Name of the game.
