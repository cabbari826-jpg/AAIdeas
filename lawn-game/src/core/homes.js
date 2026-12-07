// core/homes.js — where you live (DESIGN 8d). As the money comes in you can move to a
// nicer home: a higher monthly rent and a one-time removal fee buy a bigger place with its
// own plan and fittings, and an earlier, rested start of the day. Moving down is free.
// Each home has its own room plan (room): size, inner walls, doors, where the mower is
// parked, the wall spots, and where every piece of furniture stands in it (place).
// place: id -> [x, z, r] with r = quarter turns (r 1: what faced the back wall faces the left).
// Rust: `struct HomeTier { rent, fee, wake, room: RoomPlan }`, g.home = index.
B.HOMES = [
  { id: 'garage', rent: 120, fee: 0, wake: 0.06,   // the converted garage you start in: one room, the mower inside
    room: { hx: 5, hz: 3.6, door: { z: -0.6, w: 2.6 }, entry: { x: 2.35, w: 0.95 }, start: { x: 3.7, z: -1.3, a: 0.2 },
      calendar: { x: -2.35 }, board: { x: 3.4 }, bench: { x: 3.85 }, cat: [1.1, -2.0], spawn: [1.6, 1.6],
      walls: [], solid: [], place: {} } },
  { id: 'cottage', rent: 200, fee: 150, wake: 0.035,   // a log cottage: bed alcove, stone hearth, a lean-to shed for the mower
    room: { hx: 5.8, hz: 4.0, door: { z: -1.2, w: 2.6 }, entry: { x: 1.75, w: 0.95 }, start: { x: 4.4, z: -1.6, a: 0.2 },
      calendar: { x: 0.65 }, board: { x: 4.35 }, bench: { x: 4.35 }, cat: [0.2, -1.6], spawn: [1.2, 0.6],
      // the shed's plank half-wall and the alcove's curtain post
      walls: [{ x: 2.95, z0: -4.0, z1: -0.3, h: 1.15, kind: 'planks' }, { x: -3.35, z0: -4.0, z1: -1.55, h: 2.4, kind: 'logs' }],
      solid: [{ x0: -4.15, z0: -1.25, x1: -3.45, z1: -0.55 }],   // the rocking chair by the hearth
      place: { bed: [-4.6, -2.62, 1], kitchen: [-2.0, -3.62, 0], fridge: [-0.42, -3.6, 0], bowl: [1.0, -3.3, 0], fancyBowl: [0.6, -3.3, 0],
        stove: [-5.2, 0.35, 0], catBed: [-4.3, 1.35, 0], table: [-1.4, -0.9, 0], rug: [-4.15, 2.65, 0], ball: [-1.2, 1.9, 0],
        tv: [-5.5, 2.65, 0], console: [-5.5, 3.65, 0], sofa: [-3.1, 2.65, 0], lamp: [-2.2, 3.55, 0], pc: [1.6, 2.9, 0], scratcher: [2.5, 1.2, 0] } } },
  { id: 'house', rent: 320, fee: 400, wake: 0.015,   // a town house: bedroom, living room with a hearth, kitchen island, a real garage
    room: { hx: 7.0, hz: 4.4, door: { z: -1.6, w: 2.6 }, entry: { x: -2.55, w: 0.95 }, start: { x: 5.2, z: -1.9, a: 0.2 },
      calendar: { x: -0.1 }, board: { x: 4.9 }, bench: { x: 4.9 }, cat: [-0.6, -1.8], spawn: [0.0, 1.4],
      walls: [{ x: -3.2, z0: -4.4, z1: 0.3, h: 2.4, kind: 'plaster' }, { x: 2.7, z0: -4.4, z1: -0.5, h: 2.4, kind: 'garage' }],
      solid: [{ x0: -0.15, z0: -2.75, x1: 1.65, z1: -2.05 }, { x0: -6.95, z0: -1.6, x1: -6.35, z1: 0.0 }, { x0: -6.45, z0: -4.4, x1: -5.95, z1: -3.9 }, { x0: -4.25, z0: -4.4, x1: -3.75, z1: -3.9 }, { x0: 6.2, z0: -4.4, x1: 7.0, z1: -3.5 }, { x0: -6.95, z0: 1.4, x1: -6.4, z1: 3.0 }],
      place: { bed: [-5.1, -3.2, 0], kitchen: [0.6, -4.05, 0], fridge: [2.2, -4.0, 0], bowl: [-1.95, -3.0, 0], fancyBowl: [-1.5, -3.0, 0],
        stove: [-1.2, -4.0, 3], catBed: [-4.6, -0.6, 0], table: [1.0, 0.0, 0], rug: [-1.6, 1.8, 0], ball: [0.2, 2.9, 0],
        tv: [-2.95, 1.7, 0], console: [-2.95, 2.8, 0], sofa: [-0.9, 1.7, 0], lamp: [-2.7, 3.7, 0], pc: [3.3, 2.6, 0], scratcher: [-4.6, 2.6, 0] } } },
];
B.homes = {
  cur(g) { return B.HOMES[g.home || 0]; },
  rent(g) { return this.cur(g).rent; },
  wake(g) { return this.cur(g).wake; },
  room(tier) { return B.HOMES[tier || 0].room; },
  // a bigger home: the camera stands further back
  camNear(L) { return 0.8 * Math.max(L.lawn.hx / 5, L.lawn.hz / 3.6); },
  fee(g, i) { return i > (g.home || 0) ? B.HOMES[i].fee : 0; },
  canMove(g, i) { return i >= 0 && i < B.HOMES.length && i !== (g.home || 0) && g.cal.money >= this.fee(g, i); },
  move(g, i) {
    if (!this.canMove(g, i)) return false;
    g.cal.money -= this.fee(g, i); g.home = i; g.emit('moved', B.HOMES[i].id); return true;
  },
};
