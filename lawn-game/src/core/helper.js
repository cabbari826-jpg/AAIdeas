'use strict';
// core/helper.js — a hired helper (DESIGN 8t, 0.36). Sam, the lad from next door, asks for work once
// you are known in town (after the uncle's week, day 60+, rating 4.0+). From then on he takes the
// easiest lawn from each morning's board (the smallest plain mowing job) and you keep 40% of its
// pay on the evening receipt. Nothing to manage, no wages, no risk: more lawns mowed in town.
// Rust: `fn unlock(g) -> Option<Card>`, `fn board(g, offers)`, `fn bill(g) -> Option<Line>`.
B.helper = {
  DAY: 60, REP: 4.0, SHARE: 0.4,
  hired(g) { return !!(g.helperS && g.helperS.since != null); },
  unlock(g) {
    if (this.hired(g) || !g.story || !g.story.left) return null;
    const rep = g.rep == null ? B.reputation.START : g.rep;
    if (B.story.dayOf(g) < this.DAY || rep < this.REP) return null;
    g.helperS = { since: g.cal.day }; return { type: 'note', key: 'helper', i: 0 };
  },
  // the smallest plain lawn of today's board is Sam's (not a regular's, not a pattern, not at night)
  board(g, offers) {
    if (!this.hired(g) || offers.length < 3) return offers;
    let pick = null;
    for (const o of offers) if (o.kind === 'mow' && !o.client && !o.pattern && !o.pitch && o.time !== 'night' && !o.locked && (!pick || o.area < pick.area)) pick = o;
    if (!pick) return offers;
    g.helperS.today = { day: g.cal.day, seed: pick.seed, base: pick.base };
    return offers.map(o => o === pick ? Object.assign({}, o, { helper: true, locked: true, lock: 'helper' }) : o);
  },
  bill(g) {
    const T = this.hired(g) && g.helperS.today;
    return T && T.day === g.cal.day ? { id: 'helperPay', v: Math.round(T.base * this.SHARE) } : null;
  },
};
