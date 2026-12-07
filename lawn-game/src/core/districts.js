'use strict';
// core/districts.js — the town map (DESIGN 8j, 0.32). Districts open with your reputation and time;
// each pays a little more. The last one is the city, where the uncle has his office: the first job
// done there is the story's milestone (meeting Walter again), then "The First Season" is complete
// and the game goes on ("Your Own Way"). Rust: a table + `fn board(g, offers)`, `fn unlock(g)`.
B.DISTRICTS = [
  { id: 'village',   rep: 0,   day: 0,   pay: 1.0 },
  { id: 'riverside', rep: 4.0, day: 30,  pay: 1.1 },
  { id: 'oldtown',   rep: 4.2, day: 90,  pay: 1.2 },
  { id: 'hills',     rep: 4.3, day: 180, pay: 1.3 },
  { id: 'city',      rep: 4.5, day: 300, pay: 1.45, final: true }   // a whole year: all four seasons before the uncle,
];
B.districts = {
  open(g) { return (g.districts = g.districts || ['village']); },
  // each morning: a district whose stars and days are reached opens (one a morning, after the uncle left)
  unlock(g) {
    if (!g.story || !g.story.left) return null;
    const open = this.open(g), d = B.story.dayOf(g), rep = g.rep == null ? B.reputation.START : g.rep;
    const next = B.DISTRICTS.find(D => !open.includes(D.id));
    if (!next || rep < next.rep || d < next.day) return null;
    open.push(next.id); g.emit('district', next.id); return { type: 'note', key: 'district', i: 0, district: next.id };
  },
  // the board: cards spread over the open districts, the pay scaled by each
  board(g, offers) {
    const open = this.open(g);
    offers.forEach((o, i) => { if (o.client) { o.district = 'village'; return; } const D = B.DISTRICTS.find(x => x.id === open[(g.cal.day + i) % open.length]); o.district = D.id; o.base = Math.round(o.base * D.pay / 5) * 5; });
    return offers;
  },
  // after a finished job in the city, the first time: the uncle, then the closing card
  finale(g, offer) {
    if (!offer || offer.district !== 'city' || !g.story || g.story.done) return null;
    g.story.done = true;
    return [0, 1, 2].map(i => ({ type: 'talk', who: 'uncle', key: 'meet', i })).concat([{ type: 'note', key: 'complete', i: 0 }]);
  },
};
