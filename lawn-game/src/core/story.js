// core/story.js — the story around the work (user, 2026-12-07; DESIGN 8i).
// Burnt out by the city, you come to the countryside to your uncle Walter (about fifty), who
// mows lawns for the neighbours. His "company" is a small house with a garage, an old mower,
// a cat and a faded sign. He is grumpy at first. For one week he helps: he refuels the mower
// before each job, mends and sharpens it overnight and cooks supper; every morning he has one
// piece of advice (the tutorial). On the eighth morning he leaves for the city "to grow the
// company" and hands you the local branch (the house) and its "operations manager" (the cat,
// only his joke). After that, letters arrive now and then: from him, from mum, from dad.
// Text lives in ui/strings.js under `story`; here only ids, days and rules.
// A card: { type: 'intro'|'talk'|'letter'|'note', who: 'uncle'|'mum'|'dad'|null, key, i }.
// Rust: `struct Story { day0, left, read: BitSet }`, `fn morning(&Game) -> Vec<Card>`.
B.STORY = {
  COMPANY: 'Old Blade & Co.',   // the name on the sign (the user picks it)
  WEEK: 7,   // the uncle stays this many days
  // the ginger kitten from the snow is named by the player (user, 2026-12-07): "only these came to mind"; same in every language
  KIT_NAMES: ['Pumpkin', 'Marmalade', 'Ginger', 'Snowball'],
  // letters about the kitten (user: the uncle writes about it), days after it was named; [days, from, key]
  KIT_LETTERS: [[3, 'uncle', 'k1'], [16, 'uncle', 'k2'], [40, 'mum', 'k3'], [125, 'uncle', 'k4'], [300, 'uncle', 'k5']],
  // letters: [day after the start, from, key]; shown the morning they arrive
  LETTERS: [[10, 'uncle', 'u1'], [14, 'mum', 'm1'], [21, 'dad', 'd1'], [30, 'uncle', 'u2'], [45, 'mum', 'm2'], [60, 'uncle', 'u3'],
    [75, 'dad', 'd2'], [92, 'mum', 'm3'], [120, 'uncle', 'u4'], [150, 'dad', 'd3'], [185, 'uncle', 'u7'], [215, 'mum', 'm5'], [240, 'dad', 'd4'], [268, 'uncle', 'u5'], [330, 'uncle', 'u8'], [306, 'mum', 'm4'], [365, 'uncle', 'u6']],
};
B.story = {
  // a new game: the story starts today; an old save without it counts as long past the week
  fresh(day) { return { day0: day, left: false, read: [] }; },
  ensure(g) { if (!g.story) g.story = { day0: g.cal.day - B.STORY.WEEK - 1, left: true, read: [] }; return g.story; },
  dayOf(g) { return g.cal.day - this.ensure(g).day0; },
  // the kitten's name, or null until the player picks one
  kitName(g) { return g.kitten && g.kitten.name || null; },
  nameKit(g, i) { const n = B.STORY.KIT_NAMES[i]; if (!g.kitten || !n) return false; g.kitten.name = n; g.kitten.named = g.cal.day; g.emit('purr'); return true; },
  uncleHere(g) { return !!g.story && !g.story.left; },
  // the first morning: who you are and why you came, then the uncle's welcome
  intro() { return [{ type: 'intro', key: 'intro', i: 0 }, { type: 'intro', key: 'intro', i: 1 }, { type: 'intro', key: 'intro', i: 2 },
    { type: 'talk', who: 'uncle', key: 'hello', i: 0 }, { type: 'talk', who: 'uncle', key: 'hello', i: 1 }]; },
  // each morning: a letter that came, the uncle's advice for the day, or his farewell
  morning(g) {
    const S = this.ensure(g), d = this.dayOf(g), out = [];
    const kn = this.kitName(g), ka = kn ? g.cal.day - (g.kitten.named || g.kitten.day) : -1, due = B.intro.letters(g).filter(l => l[0] <= d).concat(B.STORY.LETTERS.filter(l => l[0] <= d), B.STORY.KIT_LETTERS.filter(l => l[0] <= ka), B.clients.letters(g));
    for (const [, who, key] of due) if (!S.read.includes(key) && S.left) { S.read.push(key); out.push({ type: 'letter', who, key, kit: kn }); break; }   // one a morning
    if (!S.left && d >= 1 && d < B.STORY.WEEK) {
      if (S.mended) out.push({ type: 'talk', who: 'uncle', key: 'mended', i: 0 });
      out.push({ type: 'talk', who: 'uncle', key: 'tip', i: d - 1 });
    }
    if (!S.left && d >= B.STORY.WEEK) {
      for (let i = 0; i < 3; i++) out.push({ type: 'talk', who: 'uncle', key: 'bye', i });
      out.push({ type: 'note', key: 'gone', i: 0 });
      S.left = true;
    }
    S.mended = false;
    return out;
  },
  // home after the day's work, while he is here: a word on how it went (warmer as the week goes)
  evening(g, stars) {
    if (!this.uncleHere(g) || !stars) return [];
    const d = this.dayOf(g);
    return [{ type: 'talk', who: 'uncle', key: stars >= 4 ? 'good' : 'bad', i: Math.min(d, 6) % (stars >= 4 ? 7 : 3) }];
  },
  // tapping him in the yard or at home: one of his sayings
  chat(g) { const S = this.ensure(g); S.chat = ((S.chat || 0) + 1) % 6; return [{ type: 'talk', who: 'uncle', key: 'chat', i: S.chat }]; },
  // overnight, while he is here: he mends and sharpens your machine (the rental too), refuels the can
  overnight(g) {
    if (!this.uncleHere(g)) return;
    const G = g.gear, worn = G.cond < B.mowers.REPAIR_MAX - 0.01 || G.sharp < 0.99;
    if (worn) { G.cond = Math.max(G.cond, B.mowers.REPAIR_MAX); G.sharp = 1; g.story.mended = true; }
  },
  // where he stands: in the yard by his sign, at home by the workbench
  spot(g) {
    if (!this.uncleHere(g) || !g.level) return null;
    if (g.level.yard) return { x: g.level.yard.garage.x - 2.3, z: g.level.yard.front + 1.4 };
    if (g.level.home) { const R = B.homes.room(g.level.home.tier); return { x: R.bench.x - 1.0, z: -g.level.lawn.hz + 1.1 }; }
    return null;
  },
};
// warm tea for winter jobs, an energy drink for night jobs (user, 2026-12-07): out in the snow
// the hands slowly freeze, at night sleep slowly comes; past COLD the gardener and the machine go
// at 80%. A drink from the shopping list (tap its icon) resets it and keeps it away for a while.
B.comfort = {
  RISE: 1 / 150,   // a full meter in two and a half minutes of work
  COLD: 0.7, SLOW: 0.8, KEEP: 90,
  kind(g) { return g.modeName !== 'mow' || !g.level ? null : g.level.time === 'night' ? 'night' : g.level.season === 'winter' ? 'winter' : null; },
  item(kind) { return kind === 'night' ? 'energy' : 'tea'; },
  // called first thing in a job's step: the meter goes up, the input slows past the mark
  apply(g, dt, input) {
    const k = this.kind(g), j = g.job; if (!k || !j || (j.phase !== 'play' && j.phase !== 'water')) return input;
    if (j.warmT > 0) j.warmT -= dt; else j.comfort = Math.min(1, (j.comfort || 0) + dt * this.RISE);
    if (j.comfort >= this.COLD && !j.coldTold) { j.coldTold = true; g.emit(k === 'night' ? 'sleepy' : 'cold'); }
    if (j.comfort < this.COLD || !input || !input.steer) return input;
    return Object.assign({}, input, { steer: Object.assign({}, input.steer, { mag: input.steer.mag * this.SLOW }) });
  },
  drink(g) {
    const k = this.kind(g), it = k && this.item(k); if (!k || !(g.inv[it] > 0)) return false;
    g.inv[it]--; g.job.comfort = 0; g.job.warmT = this.KEEP; g.job.coldTold = false; g.emit(k === 'night' ? 'drinkEnergy' : 'drinkTea'); return true;
  },
};
