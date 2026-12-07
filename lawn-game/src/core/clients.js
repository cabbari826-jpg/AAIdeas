'use strict';
// core/clients.js — regular clients (DESIGN 8n, 0.31). Five neighbours who call again and again:
// the same garden every time (fixed seed), a note after each visit (request, thanks, a small gift),
// gardens that change with the visits and the seasons (decorations behind the back fence), and a
// seasonal letter once you know each other. They start calling after the uncle has left.
// Rust: plain tables + `fn board(g, offers)`, `fn visited(g, id) -> Card`.
B.CLIENTS = [
  // id, fixed garden seed, story day they first call, gift on the 4th visit, their seasonal letter
  { id: 'rose',    seed: 50011, from: 8,  gift: ['treats', 1], letter: 'winter' },   // the rose lady: beds everywhere
  { id: 'tom',     seed: 50123, from: 11, gift: ['cans', 1],   letter: 'autumn' },   // an old man and his dog Biscuit
  { id: 'parkers', seed: 50237, from: 14, gift: null,          letter: 'summer' },   // a young family, kids' drawings
  { id: 'lin',     seed: 50349, from: 18, gift: ['tea', 1],    letter: 'spring' },   // a beekeeper
  { id: 'hale',    seed: 50461, from: 22, gift: ['money', 10], letter: 'autumn' },   // a retired colonel who loves order
];
B.clients = {
  NOTES: 5,   // notes per client: visits 1..4, then the 5th repeats as a friendly word
  get(id) { return B.CLIENTS.find(c => c.id === id); },
  visits(g, id) { return (g.clients && g.clients[id] && g.clients[id].v) || 0; },
  // which regular calls today (one at most; each about every six days once they know you)
  today(g) {
    if (!g.story || !g.story.left) return null;
    const d = B.story.dayOf(g), c = B.CLIENTS[g.cal.day % 6];
    return c && d >= c.from ? c : null;
  },
  // the morning board: the regular takes the middle card (never the night slot)
  board(g, offers, sunFrac) {
    const c = this.today(g); if (!c || offers.length < 2 || g.taken.includes(c.seed)) return offers;
    const o = B.board.card(c.seed, { season: g.cal.season, client: c.id, visit: this.visits(g, c.id) }, sunFrac);
    o.client = c.id; o.visit = this.visits(g, c.id); offers[1] = o; return offers;
  },
  // what stands behind their back fence: grows with the visits, dressed for the season
  decor(id, visit, season, L) {
    const D = { rose: [['bench', 1], ['birdhouse', 3]], tom: [['doghouse', 1], ['bench', 3]], parkers: [['swing', 2], ['birdhouse', 4]],
      lin: [['hive', 1], ['hive', 3]], hale: [['lantern', 1], ['gnome', 3]] }[id] || [];
    const out = D.filter(d => visit >= d[1] - 1).map(d => d[0]);   // the visit about to happen counts
    if (visit >= 1 && season === 'autumn') out.push('pumpkins');
    if (visit >= 1 && season === 'winter') out.push('lantern');
    const hx = L.lawn.hx, z = -L.lawn.hz - 1.1;
    return out.map((type, i) => ({ type, x: -hx + 1.6 + i * Math.min(3.2, (2 * hx - 3.2) / Math.max(1, out.length - 1)), z }));
  },
  // after a finished job: count the visit, give the gift, return the client's note card
  visited(g, id) {
    const c = this.get(id); if (!c) return null;
    g.clients = g.clients || {}; const S = g.clients[id] = g.clients[id] || { v: 0 }; S.v++;
    if (S.v === 4 && c.gift) { const [k, n] = c.gift; if (k === 'money') g.cal.money += n; else g.inv[k] = (g.inv[k] || 0) + n; g.emit('gift', id); }
    return { type: 'letter', note: true, who: id, key: 'n_' + id + Math.min(S.v, this.NOTES) };
  },
  // seasonal letters from the ones you know (2+ visits), one each, in their season
  letters(g) {
    return B.CLIENTS.filter(c => this.visits(g, c.id) >= 2 && g.cal.season === c.letter).map(c => [0, c.id, 'c_' + c.id]);
  },
};
