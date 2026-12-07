'use strict';
// core/intro.js — new things arrive one at a time after the uncle's week (DESIGN 8v, 0.38).
// Each feature waits for its own letter (from Walter, Mum or a client) a few days apart; until that
// letter is read the feature simply isn't there (no watering orders, no weather, no album button...).
// The town map shows up with the first new district, the helper with Sam's note (core/helper.js).
// Old saves from before the story have everything. Rust: a table + `fn has(g, id) -> bool`.
B.INTRO = [   // [story day, who writes, feature]
  [9, 'uncle', 'water'], [12, 'uncle', 'weather'], [15, 'mum', 'album'], [19, 'rose', 'pattern'],
  [24, 'uncle', 'garden'], [33, 'uncle', 'night'], [40, 'hale', 'pitch'],
];
B.intro = {
  key(id) { return 'i_' + id; },
  has(g, id) {
    if (id === 'map') return !g.story || B.districts.open(g).length > 1;
    const S = g.story, r = B.INTRO.find(x => x[2] === id);
    return !S || !r || S.read.includes(this.key(id)) || B.story.dayOf(g) >= r[0] + 10;   // a save from before 0.38 doesn't lose what it had
  },
  // due letters for story/morning: they go before the others, still one letter a morning
  letters(g) { return B.INTRO.map(([d, who, id]) => [d, who, this.key(id)]); },
  // today's board without what hasn't been introduced yet
  board(g, offers) {
    const ok = id => this.has(g, id);
    return offers.filter(o => (ok('night') || o.time !== 'night') && (ok('pitch') || !o.pitch))
      .map(o => Object.assign({}, o, ok('water') ? {} : { water: null, waterPay: 0 }, ok('weather') ? {} : { weather: null }, ok('pattern') || !o.pattern ? {} : { pattern: null, pat: null, lock: o.lock === 'roller' ? null : o.lock, locked: o.lock === 'roller' ? false : o.locked }));
  },
};
