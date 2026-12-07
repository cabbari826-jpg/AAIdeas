'use strict';
// core/garden.js — your own garden (DESIGN 8q, 0.33): things for the yard in front of the house,
// bought on the newspaper's garden page. Pure money sink and coziness, no mechanics. Each thing has
// its own fixed spot (no placing UI); the mower and the gardener go around them.
// Rust: a table + `fn buy(g, id) -> bool`, `fn decor(garden, yard) -> Vec<Decor>`.
B.GARDEN = [
  { id: 'gnome',     price: 8,  at: [[-1.0, 0.5]], r: 0.3 },
  { id: 'birdhouse', price: 10, at: [[-6.6, 'mid']], r: 0.3 },
  { id: 'feeder',    price: 12, at: [[4.3, 0.5]],  r: 0.4 },    // a cat feeder for Sir Whiskers
  { id: 'flowers',   price: 15, at: [[-5.5, 0.6]], r: 0.7 },
  { id: 'lanterns',  price: 18, at: [[-2.6, 'gate'], [2.6, 'gate']], r: 0.25, type: 'lantern' },
  { id: 'bench',     price: 20, at: [[-3.7, 0.7]], r: 0.7 },
  { id: 'lights',    price: 25, at: [[0, 0]],      r: 0 },      // fairy lights along the house front
  { id: 'hive',      price: 30, at: [[6.6, 4.6]], r: 0.4 },   // a beehive, Ms. Lin's advice
];
B.garden = {
  owned(g) { return (g.garden = g.garden || []); },
  buy(g, id) {
    const it = B.GARDEN.find(x => x.id === id), own = this.owned(g); if (!it || own.includes(id)) return false;
    const cost = B.sale.price(g, it.price);   // sale day: 10% off
    if (g.cal.money < cost) return false; g.cal.money -= cost; own.push(id); g.emit('bought', id); return true;
  },
  // yard decorations: z given from the house front, 'gate' = by the gate, 'mid' = the middle of the side
  decor(garden, Y, lawn) {
    const out = [];
    for (const it of B.GARDEN) if ((garden || []).includes(it.id))
      for (const [x, zz] of it.at) out.push({ type: it.type || it.id, x, z: zz === 'gate' ? lawn.hz - 0.5 : zz === 'mid' ? 2.0 : Y.front + zz, r: it.r, w: it.id === 'lights' ? Y.house.w : 0 });
    return out;
  },
};
