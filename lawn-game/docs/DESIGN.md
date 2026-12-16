# Lawn Seasons — Game Design Document

Name: **Lawn Seasons**; store title **"Lawn Seasons: Cozy Mowing"** (a different game, "Sunday Lawn Seasons", exists on Google Play, so the subtitle keeps them apart). Prototype codename was Biçin. Package `az.studio.lawnseasons`. Status: prototype 0.5, procedurally generated lawns.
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

**Core and modules.** The base game stays lean: mowing, the mower, pay, the
garage and the cat. Most other content is added later as separate modules, each
one self-contained (its own job type, tools, minigames and art): leaves
(blower + rake), pool cleaning, snow clearing, night jobs, repair minigames,
and more. A module plugs into the engine's mode registry (see `ENGINE.md`)
without changes to the rest of the game.

Each job is a data file: map, task type, pay, deadline, client rules, hazards, time of day, season.

**Task types (planned)**
- Mowing (prototype exists): cut all grass in the marked area. Stripes and clippings, auto-finish of the last few tufts.
  - **Grass height varies.** Some lawns are neglected: patches have grown as tall as
    the gardener. The mower cannot take them; the gardener gets off, cuts them down
    with a **scythe** on foot, then levels the lawn with the mower.
  - **Overgrown lawns look different from each other**: not only swirling waves, but
    clumps, tussocks, patchy bald spots, weedy corners, flattened tracks, meadow flowers.
  - **Pattern orders.** Some clients want a mowing pattern: stripes, checks,
    diagonals, circles, a logo. Patterns need **special blades / rollers** bought in the shop.
  - **Football pitch** levels: a big field with lines, mowed in exact stripes or checks
    for a match day.
- Autumn leaves, in stages: blow the leaves into piles with a leafblower, rake the
  piles in, collect them into bags or a cart, then take them away (compost or the
  truck). Each stage is a short, satisfying task of its own.
- Pool cleaning (summer, sometimes): skim leaves and bugs off the surface with a net,
  brush the walls, vacuum the bottom, check the water.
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
| Fuel (petrol; electric/battery mowers as later upgrades) | Burns while driving, faster in tall grass and with turbo; a round dial in the corner; when empty the mower coughs and stops | **Fuel is limited:** refuel only from jerry cans you bought and brought (one can = 60% of a tank; hold to pour, don't overfill). No cans left: borrow the client's petrol for a small fee (-10), never a dead end |
| Blade sharpness | Dull blades leave uneven, uncut patches | Sharpen: rhythm/drag minigame on a whetstone |
| Blade jam | Thick grass, branches or stones jam the blade | Clear it: tap out the twigs/stones in order |
| Engine health | Hitting a rock or a tree damages the engine; heavy damage stalls it | Repair: swap or tighten parts, a short puzzle |

Rules: warnings come early and clearly (sputter sound, smoke puff, icon). Breakdowns
pause the driving and open the repair minigame; the player always can fix things on
the spot. Upgrades reduce how often things break.

**Nitrous oxide (NOS).** A shop item: a shot gives a short turbo (about 6 s, faster mower, double fuel use). Shown as a small blue bottle with a count under the fuel dial; tap it to fire.

## 6. Garage (home base) — see 8a: the home is the inside of the converted garage

A cozy, warm-lit garage between jobs.
- Job board with today's offers.
- Workbench: upgrades and parts (bigger tank, sharper/stronger blades, bumper, engine, wider deck, lights for night jobs, snow plough attachment, leafblower, rake, leaf collector, pool net and vacuum).
- Shop shelf: jerry cans (carry one or several to a job), nitro shots, spare parts, cat food, cat toys.
- Decorations bought with savings (lamps, plants, posters, radio).

## 7. The cat

A tuxedo cat lives in the garage. It is a pet, not a companion on jobs.
- Needs feeding; a hungry cat looks sad and meows, never dies or runs away.
- Toys can be bought; the cat plays with them, sleeps on the mower seat, rubs against legs.
- Petting the cat is always available. Pure comfort, no stats penalty for the player.

## 7a. The ginger kitten (story)

- In **winter**, while clearing snow, the player notices something moving under a
  snowdrift. Digging carefully reveals a shivering **ginger kitten**. The player warms it
  and takes it home.
- Over the following year the kitten **grows up** (kitten → young cat → adult), visibly.
- Ginger cats are playful and full of character: it gets into things, steals gloves,
  naps in the grass catcher, chases leaves in autumn. These become small **story moments**
  in the garage and sometimes at jobs.
- The tuxedo cat and the ginger kitten have their own relationship (wary at first, then friends).

## 8. Seasons, days and nights

**Time is the sun (decided).** The sunlight in the world itself is the clock: light direction, warmth, shadow length and the sky change visibly during one job (a day lasts ~7 minutes of play in summer, ~4 in winter). There is no clock, countdown or sun icon on screen; at most a small line with the client's wish ("by sunset"). The player
starts early in the morning and the sun moves across the sky during the job; its
position, the light colour and the shadow length tell the time. Clients say
"finish before sunset" or "before I'm back at noon". Finishing earlier earns a
bonus, finishing late gives less pay, and a job never fails because of time.
Days are shorter in winter (the sun is lower and sets sooner), longer in summer.


- Seasons cycle: spring, summer (mowing), autumn (leaves), winter (snow).
- Each season changes the palette, weather and job types.
- Day and night missions; night uses lamps and moonlight; mower lights become an upgrade.
- Signature level: a night village job inspired by *The Starry Night*.

## 8a. Calendar, days and the garage loop (user, 2026-12-01)

- **A real calendar.** The game year has as many days as a real one (365), starting in
  spring. Seasons follow the calendar (spring Mar–May, summer Jun–Aug, autumn Sep–Nov,
  winter Dec–Feb); the job types and the palette change with them.
- **One job ≈ one day.** A job takes roughly a day of sunlight. Finish early and the
  pager offers another job the same day (smaller, nearby) — the challenge is fitting
  more work into the daylight. At sunset the day ends wherever you are.
- **Evening in the garage.** After each day the gardener comes home to the garage, which
  is **free-roam on foot**: walk around, customise and decorate it, use the workbench
  and shop shelf, look after the machine, pet and feed the cat.
- **End of day = tear-off calendar.** When the player is done at home they press the
  "next day" button; a wall calendar fills the screen, the page with today's date is torn
  off and falls away, revealing tomorrow. Then the next morning starts.
- **Order of a day (user, 2026-12-01, built in v0.18).** Job(s) → "Go home" → the garage
  in the evening (free walk, the cat) → the calendar on the garage wall ends the day →
  the evening bill → the page is torn off → **morning: the player chooses the job** on a
  board of a few yards (size, little plan, pay, deadline by the sun, "needs a scythe"),
  or **skips the day** ("Stay home"). "Another job" after a job opens the same board.
- **Living costs (user, 2026-12-01).** Every day costs a set amount: the gardener has to
  live on something — groceries and cat food daily (plus refilling the petrol can). The
  summary comes as a **paper receipt** at the end of the day, then the calendar page.
  **Rent is paid at the end of each month.** A negative balance is allowed (no game over).
- **Home = the inside (user, 2026-12-01).** "Garage" means the living space inside: bed,
  kitchen, fridge, TV, computer, game console. Many of these are **bought with money**
  from jobs; **variants for customisation** come later (colours, styles). For the cat:
  toys, different bowls, a scratching post. Built in v0.19: one room seen from above with
  the front wall cut away, starter furniture, taped outlines where things can be bought.
- **The receipt has a shopping list (user, 2026-12-01).** Next to the receipt the player
  ticks extras to buy: a treat for the cat (given to it at home, it eats and purrs),
  a spare petrol can, nitro. Nothing is free any more; extras only while money lasts.
- **No fridge at the start (user, 2026-12-01).** Supper is delivered (takeout, dearer);
  buying the fridge switches to cheaper groceries: the gardener cooks at home.
- **Later: cooking minigames (user, 2026-12-01).** Once the fridge is bought, cooking
  supper can be a small minigame (chop, stir, time the stove).
- **Cozy (user, 2026-12-01).** Visible doors (front door with doormat and coat hooks, the
  half-raised garage door), a wood stove with a fire; the cat sleeps in its basket by the
  stove, mostly in winter. Warm light, fairy lights, wallpaper, pictures, books, plants.
- **Treat minigame (user, 2026-12-01, built v0.22).** Giving a treat: the camera comes close
  to the cat, the player holds and drags the treat pouch with a finger or the mouse; at the
  cat's mouth the cat licks; three hearts fill; then it purrs and the camera goes back.
- **Own yard and doors (user, 2026-12-01, built v0.22).** The front door and the garage
  door open and close. Out of the front door on foot, or out of the garage on the mower,
  into the gardener's own yard: walk, ride, practise mowing (no pay, no fuel).
- **Later: a better home.** In the future the gardener can move to a better house.
- **Later: minigames with the cat (user, 2026-12-01).** Choosing to stay home can mean
  spending the day playing with the cat. In a minigame **the camera moves in close to the
  cat** and the play is directly with it (string, laser dot, ball, brushing, hide and
  seek). Not built yet.

## 9. The gardener on foot

The player character can get off the mower and walk around:
- Get on / off the mower with one button near the machine.
- On foot: walk, open gates, move small objects out of the way (toys, hoses, gnomes),
  pick up branches and stones before mowing, refill fuel from the can, start the
  repair minigames at the mower, talk to the client, enter the garage.
- Interactions use one context button ("hand" icon) that appears near an object,
  so controls stay simple: drag to move, tap the button to act.

## 10. Procedural levels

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

## 11. Visual direction (agreed so far)

- The player starts with the small boxy mower. A better, more detailed ride-on mower
  (hood, headlights, steering wheel, grass catcher) is a later upgrade in the shop.

- 3D geometry with pixel-sized marks painted into materials, not a screen pixel filter.
- Monet palette: warm yellow light, lilac/violet shadows, broken colour dabs.
- Van Gogh flow: brushstrokes follow swirling flow fields; gusts of wind travel as waves.
- Canvas weave over everything; water calmer than foliage; foliage the richest.
- Pixel UI font (Press Start 2P, OFL) with Azerbaijani letters, dark navy panels, ochre buttons.

## 12. Controls and accessibility

- **Main menu:** Continue (if saved), New game, Settings, Quit, in a column on the left;
  behind it a live level where the mower mows by itself in neat rows (attract mode).
- **Pause = the pager.** Tapping the pager (or Back on Android, Esc on PC) pauses the game; the
  pager rises to the middle of the screen, bigger. Arrow keys page through: the current job,
  Continue, Restart, Settings, Exit to menu. Exiting asks whether to save. The game also
  pauses itself when the phone leaves the app.

- Drag anywhere to drive (floating joystick); keyboard/gamepad on PC.
- HUD is drawn as objects from the world: top-left the gardener's **pager** (green LCD:
  progress, the client's wish, pay), top-right a piece of the **mower's red bodywork with a
  round fuel dial** (tap it to refuel). Both the same size; the middle stays free.
- Base UI language for menus is English; az/ru are translations (menus in English come later).
- Big UI, no pinch-zoom, no tiny targets. Language follows the system (az/ru/en).
- Must run on low-end phones (reference: Redmi 8); automatic quality steps.

## 13. Monetization (to decide)

Follows the studio rules: no forced ads; any ads only when the player opts in;
premium options later.

## 14. Open questions

1. How harsh should deductions be (flowers, gnomes)? Proposal: visible, but small.
2. Does the cat ever appear outside the garage (e.g. a photo on the HUD)?
3. Progression length: how many jobs per season, how many seasons per year of play.

### 0.24: saves, settings, colourings
- The yard keeps its stripes and the doors keep their state after the game is closed (saved as a bitset).
- Settings (title and pager page 3): language az/ru/en, vibration on/off; stored apart from the save.
- Colourings: bed, sofa, rug and cat bowl each have 3-4 multi-colour palettes (B.STYLES). Walk up to the owned
  thing, «Сменить расцветку» cycles them for free; swatches on the button show all of them, the current one raised.

## 8b. Mowers as things you live with (user ideas, 2026-12-02) — built in 0.29

All of it lives in core (Rust-portable): `core/mowers.js` (catalogue + condition), `core/heat.js`
(engine temperature), `core/reputation.js`; UI only draws what core reports.

**Ways to have a mower**
- *Client's own*: poorer clients hand you a push mower, richer ones a ride-on. Free to use,
  but damage to it is the client's loss: a fine and a lower rating.
- *Rented ride-on*: from the start the gardener can rent one from the hire shop; the rent is a
  line on the evening receipt. Good reputation: hire shop gives 10% off.
- *Own*: bought new, or second-hand. Sold second-hand too.
- Kinds: push (petrol), push (electric: no fuel, charged at home, the electricity line on the
  receipt grows), ride-on (petrol). Each has cut width, speed, fuel or battery use.

**Engine heat and breakdowns**
- Thick or tall grass and full throttle heat the engine; easy grass and idling cool it.
- A thin vertical thermometer appears beside the mower only while it is warm (no permanent
  stress meter). Red zone: the engine coughs and slows; at the top it stalls and must cool
  down (a short wait, or step off and scythe meanwhile). Repeated stalls wear the mower.

**Condition, fines, reputation**
- Every mower has condition 0..100%: wear from stalls, bumps into rocks and fences.
  Lower condition = slower, uneven cut, more fuel.
- Damage to someone else's mower (client's or rented): a fine on the receipt and a lower
  client rating. Reputation = running average of ratings (stars on the pager).
- Low reputation hides the best-paid jobs on the board; high reputation unlocks them and the
  hire discount.

**Second-hand market**
- A board in the garage (or a "classifieds" page on the pager): used mowers with random
  condition and price; selling your own gives money by condition.

**Own garage: tuning, first-person close view**
- Camera goes close to the mower (like the cat treat close-up). Paint colour, stickers,
  spoiler, engine upgrade (more power, runs hotter or cooler), seat. All cosmetic parts are
  meshes keyed by ids saved in the game state, like furniture colourings.

**Dirt and cleaning**
- Mowing dirties the mower bit by bit (shader dirt amount). A cleaning minigame at home
  (hose and sponge, drag with the finger) brings it back; a clean, shiny mower gives a small
  tip bonus and looks great.

**Suggested order** (each a release of its own, screenshots first)
1. Engine heat + thermometer + stall/cool-down (feeds everything after it).
2. Mower catalogue + condition; client's push mower vs ride-on per job; renting with a receipt line.
3. Electric push mower: battery, charging at home, electricity on the receipt.
4. Fines + reputation; board filters by reputation; 10% hire discount.
5. Second-hand market: buy and sell.
6. Own garage close-up: colour, stickers, spoiler, engine upgrade.
7. Dirt and the cleaning minigame, shine bonus.

### 8c. Grass heights and the heat bug (user, 2026-12-02) — built in 0.29
- BUG: in 0.28 the engine thermometer never appears on the user's phone (Pixel 7 Pro). Likely the
  look-ahead height feeding `j.load` stays under the threshold for the grass we generate (or the
  HUD never gets `heat`). Next: log heat/load into the heat log and fix with a real test drive.
- Three grass heights instead of two: low (today's grass), medium, tall (today's scythe grass).
  The mower can cut medium and even tall, but it heats much faster and wears more; tall is better
  scythed first. Levelgen: patches of medium/tall; contract price per height; heat ∝ height.

### 8d. Living better, the cat's bowl, taxes, refuelling, sound (user, 2026-12-06) — built in 0.29
- **Refuelling by hand** (redone 2026-12-07, user: "a physical can held in the fingers"). A
  close-up of the mower's filler neck; the jerry can is held with a finger and carried over the
  tank, and tipped by its bottom corner (ring) or with a second finger. Petrol leaves the spout only
  once the can is tipped past what is left in it (a full can pours sooner), flows faster the more
  it is tipped, and falls as drops under gravity: drops in the neck fill the tank, the rest
  splash on the bodywork (wet stains) and are lost. The arm trembles a little, more as time goes
  on. "Done" ends it early; an overfilled tank or more than a little lost counts as a spill for
  the client's rating. (core/machine.js B.modes.refuel, ui/hud.js drawRefuel)
- **Homes.** As the income grows the gardener can move: converted garage (rent 120/month),
  cottage (200, removal fee 150), house with a garden (320, fee 400), each with a rested, earlier
  start of the day. Moving down is free. The newspaper on the table has two pages: Mowers and
  Homes. (core/homes.js, B.HOMES; saved as g.home)
  User 2026-12-07: homes must be really different places, not a recoloured garage. Each home
  has its own plan (B.HOMES[i].room: size, inner walls, where the mower stands, where every piece
  of furniture goes, may be turned) and its own fittings:
  - Garage (5 x 3.6 m half-sizes): one room, the mower on concrete inside, iron stove, wallpaper
    and fairy lights, pegboard and tyres.
  - Cottage (5.8 x 4.0): log walls, wide pine boards, a bed alcove with check curtains, a stone
    hearth with a chimney breast, rocking chair, farmhouse table with benches, sage kitchen with
    open plate shelves and an enamel range, lanterns, dried herbs; the mower in a lean-to shed
    behind a plank half-wall on flagstones, with barn doors.
  - House (7.0 x 4.4): a bedroom behind an inner wall (upholstered bed, night stands, wardrobe,
    bookcase), living room with a marble fireplace and mirror, TV on the inner wall, navy kitchen
    with a hood and an island with stools, dining table with four chairs under a brass
    chandelier, herringbone parquet; a separate garage with concrete floor, shelving and a
    pegboard. Furniture variants (bed, kitchen, table, hearth) change with the home.
  The yard's house front also matches the home (plaster / logs / pale with slate roof).
- **The cat's food costs money and the bowl is filled by hand.** A bag of food (7 servings, 12)
  is on the receipt's shopping list. Every morning the bowl is empty; walk up to it and press
  "Fill the bowl". The cat comes to eat; if the bowl stays empty it waits there and meows now
  and then. With the bag empty the bowl says so. Nothing bad ever happens to the cat (no stress).
- **Taxes.** On the last day of each month the receipt takes 10% of what the month earned,
  next to the rent.
- **Sound.** Small audio files (user 2026-12-07: "better just have audio files, they are
  small"): 24 mono Opus files, ~50 KB in all, in app/assets/sfx. They are our own: rendered once
  at build time from tools/sfx_synth.js by tools/render_sfx.js, so the phone does no synthesis
  (only plays decoded buffers; loop nodes exist only while heard). Loops (engine, electric, cut,
  purr) carry 50 ms padding at both ends so the seam does not click. Engine pitch follows speed,
  load, turbo and machine kind. Settings has a Sound switch; audio stops in the background.
  (platform/sound.js)
- Later ideas: a different yard per home; cat minigames on days at home (8a).

### 8e. Sale day (user, 2026-12-07) — built in 0.29
- One day a week (every 7th game day) the shops take about 10% off supplies and things:
  furniture, mowers (new and used), tuning parts and the shopping-list extras (cat food, treats,
  spare can, nitro). Not rent, food, tax or hire.
- Only for a gardener who stays home that day: taking any job from the board forfeits it. The
  morning board says so on a sale day; at home a "Sale day -10%" tag sits under the pager and
  prices show the discount. (core/economy.js B.sale)

### 8f. Graphics settings (user, 2026-12-07) — built in 0.29
- Settings > Graphics opens its own card: quality preset Auto / Low / Medium / High (Auto starts
  high and steps down by itself when the phone cannot keep up; a fixed preset never changes),
  and switches: Shadows (no shadow passes at all when off), Wind and motion (gusts, swaying grass
  and leaves, flowing water), Effects (canvas weave, clippings, flicker), Battery saver (30 fps,
  default on). User's 27-min Pixel 7 Pro log at 60 fps: battery 30 -> 38 C, thermal 1, no drops;
  the heat is the Tensor chip itself, 30 fps stays the default.

### 8g. Everything else that was planned (user, 2026-12-07: "easiest first, all in 0.29") — built in 0.29
- Reputation bonuses: the hire shop takes 10% off at 4.5 stars; the estate card opens at 4.3.
- Repair minigames at the workbench (core/repair.js): whetstone strokes along the blade edge
  (too fast = sparks), engine = circle each loose bolt clockwise, swap the spark plug below 60%.
  A dull blade cuts a narrower strip and heats the engine; wear dulls it over time.
- Cat minigames on days at home (core/catplay.js): laser dot (watch, stalk, crouch, pounce) and
  brush (head to tail; against the fur upsets it), five hearts each.
- Summer pool cleaning (core/pool.js): sweep the net through floating leaves, shake it into the
  bucket when full (5 leaves), +20 when the water is clear.
- Autumn leaves in stages (core/drift.js): blow onto the tarps, rake what is left, bag the piles,
  carry the bags to the green bin. Winter: snow blower on the tractor, shovel on foot.
- The ginger kitten: on the first winter job it hides under the snow, the machine stops short,
  you dig it out by hand, it comes home; wary of the black cat until day 14, then friends.
- Night jobs: every third day (not winter) one night card, +25%, deadline "by dawn", headlamp
  light, moonlight, fireflies. The Starry Night (7 July): swirling blue-gold ground, stars in
  the grass, a cypress, x1.5 pay.
- Pattern orders (levelgen patternFor, grass pass bits): some clients want stripes or checks.
  Every pass lays the grass the way the mower drives (away = light); a pass along and one across
  cross into checks. Pegs mark the lanes; the board note shows the client's sketch. Pay: up to
  +35% (none below 55% right, full from 85%); under 60% costs a star. Needs the striping roller
  (shopping list, 45, once), which also makes all stripes stronger.
- Football pitch: once a week (not winter) the club wants its pitch (26 x 17 m, white lines,
  goals, corner flags) striped or checked; x1.3 pay, needs the roller.
- Sound files for all new events (tools/sfx_synth.js lateShots/lateLoops, rendered after the
  older ones so their noise is unchanged).

### 8h. 0.30: feedback after 0.29 (user, 2026-12-07)
- **New game asks first.** "New game" over an existing save opens a question card (title, "your save will be
  erased", its day and money; Cancel / Start). The old save is copied to `lawnseasons.save.v1.bak` before a
  new game starts, so an accidental tap can still be undone by hand. Back closes the card.
- **Camera cutout.** The Android shell reads the display cutout (and 30% of the rounded-corner radius on
  Android 12+) and tells the page; the HUD draws everything inside the safe rectangle with the same margin on
  both sides (symmetry), while full-screen shades still cover the strips. Close-ups that line up with the 3D
  picture (refuel, repair, treat, cat play, pool, garage) stay full-screen. `#cut=N` simulates it.
- **Mower indicators.** Under the fuel dial a small plate: the blade with its sharpness bar, the engine with
  its condition bar, and the efficiency (КПД) = cut width × top speed against the same machine new and
  sharp (`B.mowers.eff`). Green from 85%, yellow from 70%, then red.
- **Watering** (`core/water.js`). Some spring/summer day clients (30%, a pitch 60%) order watering on top of
  the mowing, shown on the job card as "Watering +N" (0.05 per m², at least 8) and counted in the deadline.
  After the mowing is finished the gardener steps off and waters; the pager counts the water. The tool
  fits the lawn: under 330 m² a **hose** (the jet lands 1.7 m ahead wherever you walk), a large lawn a
  portable **impact sprinkler** (set it down, it sweeps a 4.2 m circle; pick it up and move it), a pitch or
  a big estate a **self-propelled travelling sprinkler** (send it along a line, it crawls on until the lawn
  ends; pick it up for the next strip). The hose runs from the client's tap at the gate and trails behind,
  pulling back in when walked back along. Wet grass is darker and cooler with glints. 92% wet = done; at
  sunset the client pays for the share that got wet.
- **Free watering.** On the job-done card of a mown day lawn in spring or summer that had no watering
  ordered: "Water for free". Finishing it (at least 60% wet) earns the client's thanks: the rating moves
  as for a five-star job. It costs daylight, nothing else. "Finish" stops it any time.
- Sounds: hose hiss loop, impact-sprinkler ticking loop, setting a sprinkler down, a thank-you chime.

### 8i. 0.30: the story — "Old Blade & Co." (user, 2026-12-07)
- **Premise (user's story).** A city burn-out: the player leaves the noisy megapolis for the countryside, to
  uncle Walter (past fifty), who mows the neighbours' lawns. His "company" is a small house with a garage, an
  old mower, a cat and a faded sign. Company name chosen by the user: **Old Blade & Co.** (same in every
  language). The sign hangs over the garage door in the yard, painted in the game's own pixel letters.
- **New game** starts in the yard by the house: three short intro cards, then the uncle's grumpy welcome
  ("a city boy... have you ever even seen a mower?"), then the job board.
- **The uncle's week = the tutorial** (story days 1–6): every morning he explains ONE mechanic, nothing is
  locked or forced (day 0 controls and the first job; 1 fuel; 2 the blade and the efficiency plate; 3 the
  garage workbench, tall grass and heat; 4 the sun as the deadline, flower beds; 5 extra services: watering
  and stripes; 6 the cat's bowl, "tomorrow something important"). He stands in the yard and at home by the
  workbench ("Talk": one grumbling line). He **fills the mower** before every
  job ("Your uncle filled the mower") and **mends it overnight** (blade sharp, engine back to the repair
  level, "I sharpened the blade last night... the workbench is in the garage"). He cooks: the bill shows
  "Uncle's supper 0". Evening cards: a grudging compliment after a good job, comfort after a bad one.
- **Day 7: the farewell.** He goes to the city to grow the company, leaves the local branch (the house) and
  "the operations manager" (the cat, named by the user **Sir Whiskers**, same in every language: only a joke, lore, no mechanics) to the player: "I taught you the
  basics. I expect results." From then on the player is alone.
- **Letters** come to the mailbox by the gate, one per morning at most, from the uncle, mum or dad (13 over
  the first year, `B.STORY.LETTERS`: day 10, 14, 21, 30 ... 365). Cream paper card with a stamp. They carry
  hints (pitches in summer, tea in winter) and warmth, never tasks or penalties.
- **Tea and energy drink** (`B.comfort`). In winter the hands slowly freeze, on night jobs sleep slowly comes
  (a meter, full in ~2.5 min of work). Past 70% the gardener and machine go at 80% and a line says so.
  A drink from the evening shopping list (tea 3, autumn/winter; energy drink 5) is tapped on its chip under
  the mower plate: the meter resets and stays down for 90 s. No drink = only slower, never a failure.
- Old saves get the story as already finished (uncle gone, no intro), so nobody is thrown back to day 1.
- Architecture: all story state and rules in `core/story.js` (pure, saved in `g.story`, cards through the
  day flow in `core/dayflow.js`), drawing in `render/meshes.js` (uncle, sign, mailbox) and `ui/hud.js`
  (cards, drink chip), texts in `ui/strings.js`, nothing in `platform/` but buttons and debug params.

### 8j. 0.31: the town map (agreed 2026-12-07)
- A map of the town by districts; new districts open with reputation (and later with better gear). Clients,
  prices and kinds of lawns differ by district; the job board offers jobs from the open ones.
- In the last district the player **meets the uncle again** (his city office). This is a milestone, not the
  ending: afterwards a calm screen "The story is complete. Keep mowing as long as you like" and the game
  goes on. Later updates add more if it feels short or empty.

### 8k. Approved ideas and the versions they go into (user approved 2026-12-07)
| Version | What |
|---|---|
| 0.31 | Town map with districts by reputation (8j); **mowing feel**: haptics on cut, flying clippings, a satisfying chime when a strip is finished, a soft "whoosh" for the last patch |
| 0.32 | **Regular clients** with personalities, mini-stories, notes and small gifts; their gardens change over the weeks (new bed, a swing, a dog); **before/after photos** on the result card and an album at home |
| 0.33 | **Home garden** to decorate as the money sink: beds, paths, gnomes, a cat feeder, lights |
| 0.34 | **Gentle weather**: after rain wet grass grows faster and jobs come in, hot days want watering (ties into §8h), no punishments; the uncle's final meeting + "story complete" screen if the map is ready |
| 0.35 | **Hiring a helper** for the simple lawns (earns a share while you take the hard ones) |
Each goes in as its own small module (core logic pure and deterministic, render/ui separate), measured on
a weak phone before release.

### 8l. What Lawn Seasons is about (user + shared notes, 2026-12-07)
**Not a game about becoming the best mower. A game about starting a new, quiet life in a small town, slowly
finding your place and doing work you like.** Mowing is the core play; the emotional value is the world.
Every new feature is checked against this sentence.

**The uncle (Walter) is a person, not a tutorial voice.**
1. He does not babysit: he gives the city kid a chance, he does not think him helpless.
2. His grumbling is not a mask of kindness: he can be irritated, stubborn, disagree with the player.
3. He has his own plans: going to the city is something he wanted for years, not a device to clear the stage.
4. The relationship grows quietly: a short letter, a gifted tool, an unexpected "how is it going?".
5. He does not vanish after day 7: letters, small gifts, rare visits; meeting him in the last district (8j).

**Letters are a world-building tool**, from several senders: the uncle (his new work, advice, grumbling, small
gifts), mum and dad (life, health, something from home), clients (thanks, complaints, extra services,
invitations), town (school, town hall, sports club: events, new districts, seasonal news). 0.30 has the
uncle and parents; clients and the town come with regular clients (0.32) and the map (0.31).

**Regular clients with small evolving stories**, told through notes and their gardens, never cut-scenes.
Example, the rose lady: 1st job plain mowing; 2nd she asks to be careful by the roses; 3rd a thank-you
note; in autumn pumpkins on her porch; in winter a card in the mailbox.

**Two stages.** *The First Season* (story): arrive, the uncle's week, meet the town, become independent,
meet the uncle again in the last district. Then *Your Own Way* (free play) after a closing card: "Some time
has passed since you came here. You know the people now, you have your own home, work, and a place to call
yours. Many seasons lie ahead. And nobody is rushing you." The game goes on with no limits.

**A world that changes over time**: clients' seasonal decorations, plants that change, houses repaired,
holiday decorations in the streets, residents changing habits after events.
**Small cozy interactions**: sit on the porch, drink tea from a thermos (also on a bench during a winter
job, engine off), check the mailbox, watch the rain from the garage, play with the cat, switch on the radio.
Drinks stay pleasant extras, never survival.

**Priority (replaces the order in 8k where they differ):**
1. Story intro and tutorial (0.30, done) · 2. Regular clients + letters from clients/town (0.31)
· 3. Town map and districts (0.32) · 4. Mowing feel (0.32, small, rides along) · 5. Own garden (0.33)
· 6. Weather and seasonal interactions, cozy interactions (0.34) · 7. Photo album (0.35)
· 8. Staff and growing the business (last: costly system, needs worker AI).

### 8m. The cats' names (user, 2026-12-07)
- The tuxedo cat is **Sir Whiskers** (same in every language): the uncle's "operations manager", named in his
  lines, letters and the cat UI ("Sir Whiskers is happy!").
- The ginger kitten from the snow is **named by the player** the first evening it comes home: a card "only
  these names came to mind" with four buttons, same in every language: **Pumpkin, Marmalade, Ginger,
  Snowball** (ironic: found in the snow). Saved in `g.kitten.name`; used in the home notes, the "Pet" button
  and the letters.
- **The uncle writes about the kitten** (`B.STORY.KIT_LETTERS`, days after naming): 3 "you brought a ginger
  one home... Sir Whiskers won't approve", 16 "has Sir Whiskers accepted the new one? then {kit} is on staff",
  40 mum asks for a photo, 125 "as big as Sir Whiskers now", 300 "picked out of the snow, and no regrets".

### 8n. 0.31: mowing feel + regular clients (started 2026-12-07)
- **Feel** (`core/feel.js`): a 5 ms haptic tick every 0.5 s while the blades bite fresh grass; after a run of
  5 m+ through uncut grass that ends (0.35 s without fresh grass) a soft two-note chime + 22 ms buzz
  ("a strip is done"); the last patch: a whoosh, a 40 ms buzz and a ring of clippings around the mower.
- **Regular clients** (`core/clients.js`): Mrs. Rose (roses), Old Tom and his dog Biscuit, The Parkers (young
  family), Ms. Lin (bees), Mr. Hale (retired colonel). Names the same in every language. They start calling
  after the uncle leaves (one by one, story day 8..22); a regular takes the middle board card about every 6
  days, tagged with their name. Same garden every visit (fixed seed). After each finished visit a note
  (visit 1 hello, 2 a request, 3 thanks, 4 a gift: cat treat / fuel can / tea with honey / a tip, then a
  friendly word). Behind the back fence their garden grows with the visits (bench, doghouse, swing, hives,
  birdhouse, gnome, lantern) and dresses for the season (pumpkins in autumn, a lantern in winter). Once you
  know each other (2+ visits) each sends one seasonal letter (Rose a Christmas card, Tom autumn leaves,
  Parkers a summer party, Lin spring bees, Hale autumn order).

### 8o. Job replay in 3D (user liked, 2026-12-07) — planned with the photo album (0.35)
- On the result card a fast 3D replay of the job: the camera rises, the lawn is reset to "before" and the
  mower re-cuts it along its real path in 5–10 s (time-lapse), then settles on "after".
- No video: core records only the mower path (x, z, heading, cutting on/off) a few samples per second, a few
  KB per job, kept with the album entry. The replay re-runs `cutCircle` along the samples deterministically.
- Graphics settings switch "Replays" (off on Low / weak phones); optional top-down 2D fallback (the lawn
  plan from the job board with the path drawn in).

### 8p. 0.32: the town map — built (2026-12-07)
- `core/districts.js` (user: "longer" → about one in-game year, all four seasons before the uncle): Village
  (open), Riverside ★4.0 & story day 30 (+10% pay), Old Town ★4.2 & 90 (+20%), The Hills ★4.3 & 180 (+30%),
  The City ★4.5 & 300 (+45%, the uncle's office).
  Reputation is slow (user): rep = 0.9 old + 0.1 stars, ~7 perfect jobs from 4.0 to 4.5. Letters (17 family + 5 kitten + client notes and seasonal
  letters) are spread over the same year so no stretch feels empty. One district opens per
  morning when both are reached (a note card says so); opened ones stay open. Board cards are spread over
  the open districts (tag with the district name), regular clients stay in the Village.
- Map screen from the board ("Map" beside "Stay home"): five districts along one road, open ones in colour
  with their pay bonus, locked ones grey with a padlock and what they need, the City marked "Uncle Walter".
- The first finished job in the City: three cards of Walter in his office ("a company isn't a sign, it's
  you"), then the closing card ("The First Season" complete, keep mowing as long as you like); `story.done`.
- **Album rules (user asked, 2026-12-07):** every 5-star job is saved to the photo album automatically; any
  other job can be kept with a "Save to album" button on the result card. An entry holds the before/after
  photos and the recorded mower path, so its 3D replay can be opened from the album at any time.

### 8q. 0.33: your own garden (started 2026-12-07)
- `core/garden.js`: the newspaper's third page "Garden" sells things for the yard in front of the house: gnome
  8, birdhouse 10, cat feeder 12, flower box 15, gate lanterns 18, bench 20, fairy lights on the house 25,
  beehive 30 (sale day −10%). Bought once, each stands in its own fixed spot (no placing UI), the gardener
  and the mower go around it. Pure coziness and a money sink, no mechanics.

## 8r. Gentle weather (0.34)
core/weather.js: one weather per calendar day, deterministic (seed = day). Spring/autumn 35% rain, summer 20% rain + 35% hot, otherwise 30% grey.
- After a night of rain the grass has grown (+0.07 growth) and mowing jobs pay +10% (tag "Rain +10%" on the board). Almost no watering orders.
- Hot summer days: watering orders 60% instead of 30%.
- Grey/rainy days: the light and sky drift toward soft silver (B.weather.shade in DayClock). Never a punishment.
- Debug: #weather=rain|hot|cloudy|clear.

## 8s. Photo album + replay, built (0.35)
core/album.js. While riding, the mower's position is noted every 0.2 s (5 cm steps, up to 3000 points). A 5★ job goes into the album by itself; any other board job can be kept with the small photo button on the result card (left of Home). The play button (right of Another job) replays the job: the lawn grows back and is cut again along the same path in 8 s, with Skip, then back to the card. "Album" button at home (under End day): pages of four snapshots (the plan with the mower's path dotted over it, date, pay, stars); tap one to replay that lawn, grown again from its board card, then return home where you stood. Album holds 24 pages (oldest non-5★ dropped first). Settings > Graphics > Replays switch. Debug: #albumDemo=1, #replayAt=0..1, #doneCard=1.

## 8t. Hired helper, built (0.36)
core/helper.js. After the uncle's week, from day 60 with rating 4.0+, a note: Sam, the lad from next door, asks for work. From then on he takes the smallest plain lawn of each morning board (not a regular's, pattern, pitch or night job). That card is faded with the tag "Sam's lawn" and can't be taken, and the evening receipt has "Sam (40%)": 40% of its pay. No wages, no management, no risk. Saved as save.helper. Debug: #helper=1, #card=helper.
Walter's meeting as a proper office scene: not done yet (needs a new interior scene); the meeting is still the card sequence at home.

## 8u. Meeting Walter on the City lawn, built (0.37)
core/meeting.js. No separate office scene (cheap on weak phones): on the first City job Walter is already there, standing at the front fence and watching you mow. When the lawn is done the camera comes down close and low, the mower rolls up beside him, and the three "meet" talk cards play right there; then "First Season complete", then the result card. His first line now says he came to watch and his office is round the corner. Debug: #left=1&meet=1&doneCard=1.

## 8v. Natural gates instead of a calendar (0.38, user feedback)
core/intro.js. Everything is open from the start (album too) except what needs something real:
- Town map: appears with the first new district.
- Football pitch: only with your OWN deluxe ride-on (never with a rented or client mower). The first pitch job restores the club's overgrown old pitch (tall grass, x1.6 pay, no pattern); after that a maintenance mowing every 2 weeks (day % 14). A Wide deck (60, shopping list, only shown once you own the deluxe) cuts a 35% wider strip.
- Night jobs: need energy. You wake up with full energy; a day job costs 0.35; a night job needs 0.5 or an energy drink bought the evening before (drunk on the way). Otherwise the night card is locked with "Too tired: energy drink". Day play never needs it.
- Walter's letters still explain things a few days apart (water 9, weather 12, patterns 19, garden 24, pitch 40), but they lock nothing.
Languages (user, 2026-12-07): English (base) and Russian only; Azerbaijani switched off (strings kept in code), Russian rewritten to read naturally, and all UI hints now say "ты" like Walter does. Texts for review: tools/export_texts.js -> lawn-prototype/texts/lawn-seasons-texts-0.38-en-ru.md.

## 8w. Staying late, headlight beam, tall-grass remnants (0.41, user feedback)
- Starter mowers can't always finish a big lawn by the client's time. When that time comes and the lawn is not done, the job pauses with a question (core/overtime.js):
  - **Stay late**: keep working, into the dusk if need be (the day clock runs past sunset to B.DUSK = 1.2, light fades to night blue, the lamps come on). No star lost for lateness; a smaller late cut (-10% "Stayed late" instead of -20%, user 2026-12-16). You get tired: finished before sunset -> tomorrow you sleep in (wake at 0.3, little time); finished after sunset -> tomorrow is a rest day (wake at noon, every offer locked "Resting today"). At full dark the job ends anyway, paid for the share done (-1 star, unfinished). Staying late also empties energy (no night job tonight).
  - **Stop**: paid for the share done; late + unfinished = -2 stars.
  - Free practice, replays and night jobs never ask. Debug: #ot=ask|stay|dark|stop (#otf=1.1, #cutf=0.5), #rest=1&board=1, #card=sleptIn|restDay.
- Night light: the round pool around the player is now a beam ahead of the mower's headlights (on foot: a head torch where you look), with a faint glow at the lamp.
- Person-high grass left in narrow strips (e.g. after a push mower forced through) drew as dark striped walls; now it is the same lawn colour, lower at the rim (a slope, not a wall), with more shells so it does not read as stripes.
