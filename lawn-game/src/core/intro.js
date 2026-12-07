'use strict';
// core/intro.js — natural requirements instead of a calendar (DESIGN 8v, 0.38, user's rules):
// everything is open from the start except what needs something real:
//  - the town map: once a second district has opened (core/districts.js);
//  - the football pitch: only with your OWN big ride-on (deluxe). The first one is restoring the
//    club's overgrown old pitch (x1.6 pay), after that a maintenance mowing every two weeks;
//    a wide deck from the shopping list (after the deluxe) cuts a 35% wider strip;
//  - night jobs: need energy. You wake up full; each day job takes some; a night job needs half
//    a tank, or an energy drink from last night's shopping list (drunk on the way). Day play never
//    needs any of it.
// Walter's letters still explain things a few days apart, but they don't lock anything.
// Rust: `fn has(g, id) -> bool`, `fn board(g, offers)`, `fn startJob(g, offer)`.
B.INTRO = [[9, 'uncle', 'water'], [12, 'uncle', 'weather'], [19, 'rose', 'pattern'], [24, 'uncle', 'garden'], [40, 'hale', 'pitch']];   // letters only
B.intro = {
  DAY_COST: 0.35, NIGHT_NEEDS: 0.5, RESTORE: 1.6, DECK: 1.35,
  key(id) { return 'i_' + id; },
  has(g, id) {
    if (id === 'map') return !g.story || B.districts.open(g).length > 1;
    if (id === 'pitch') return !!g.gear && g.gear.id === 'deluxe' && !g.gear.rented;
    return true;
  },
  letters(g) { return B.INTRO.map(([d, who, id]) => [d, who, this.key(id)]); },
  energy(g) { return g.energy == null ? 1 : g.energy; },
  rested(g) { return this.energy(g) >= this.NIGHT_NEEDS || (g.inv.energy || 0) > 0; },
  board(g, offers) {
    return offers.filter(o => !o.pitch || this.has(g, 'pitch')).map(o => {
      if (o.pitch && !g.pitchRestored) return Object.assign({}, o, { restore: true, base: Math.round(o.base * this.RESTORE), pattern: null, pat: null, lock: null, locked: false });
      if (o.time === 'night' && !o.locked && !this.rested(g)) return Object.assign({}, o, { lock: 'energy', locked: true });
      return o;
    });
  },
  // taking a job: a day job tires you, a tired night out starts with the drink
  startJob(g, o) {
    let e = this.energy(g);
    if (o.time === 'night') { if (e < this.NIGHT_NEEDS && g.inv.energy > 0) { g.inv.energy--; e += 0.5; } e = Math.max(0, e - 0.5); }
    else e = Math.max(0, e - this.DAY_COST);
    g.energy = e;
  },
  // the job's mower: a wide deck on your own deluxe
  mower(g, use) { if (use.own && use.id === 'deluxe' && g.inv.deck) g.mower.cutRadius *= this.DECK; },
  settled(g) { const o = g.opts.offer; if (o && o.restore) g.pitchRestored = true; },
};
