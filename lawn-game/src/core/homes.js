// core/homes.js — where you live (DESIGN 8d). As the money comes in you can move to a
// nicer home: a higher monthly rent and a one-time removal fee buy a brighter room and
// an earlier, rested start of the day (more daylight for work). Moving down is free.
// Rust: `struct HomeTier { rent: u16, fee: u16, wake: f32 }`, g.home = index.
B.HOMES = [
  { id: 'garage',  rent: 120, fee: 0,   wake: 0.06 },    // the converted garage you start in
  { id: 'cottage', rent: 200, fee: 150, wake: 0.035 },   // sage walls, honey floor, plants
  { id: 'house',   rent: 320, fee: 400, wake: 0.015 },   // blue and gold, walnut, a chandelier
];
B.homes = {
  cur(g) { return B.HOMES[g.home || 0]; },
  rent(g) { return this.cur(g).rent; },
  wake(g) { return this.cur(g).wake; },
  fee(g, i) { return i > (g.home || 0) ? B.HOMES[i].fee : 0; },
  canMove(g, i) { return i >= 0 && i < B.HOMES.length && i !== (g.home || 0) && g.cal.money >= this.fee(g, i); },
  move(g, i) {
    if (!this.canMove(g, i)) return false;
    g.cal.money -= this.fee(g, i); g.home = i; g.emit('moved', B.HOMES[i].id); return true;
  },
};
