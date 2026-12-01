// core/home.js — the gardener's home: a converted garage. One room seen from above
// with the front wall cut away: bed, kitchen, fridge on the left and back, the mower
// parked by the big roll-up door on the right. The cat lives here. Things bought with
// job money appear in their places (core/furniture.js).
// home(seed, season, owned) returns LevelData like levelgen.generate, plus L.home.
B.levelgen.home = (seed, season, owned) => {
  const hx = 5, hz = 3.6;
  const L = { seed, season: season || 'summer', time: 'day', lawn: { hx, hz }, start: { x: 3.7, z: -1.3, a: 0.2 },
    beds: [], trees: [], rocks: [], bushes: [], pond: null, gate: { x: 0, w: 2 }, noGrass: true,
    growth: { style: 'even', base: 0.3, lean: [1, 0], patches: [] }, rects: [],
    home: { wallH: 2.4, owned: owned.slice(),
      spots: [{ id: 'calendar', x: -2.35, z: -2.95 }, { id: 'board', x: 3.4, z: -2.95 }], door: { z: -0.6, w: 2.6 }, entry: { x: 2.35, w: 0.95 } } };
  for (const id of owned) { const f = B.furniture.item(id); if (f && !f.low) L.rects.push(B.furniture.rect(f)); }
  L.rects.push({ x0: 3.1, z0: -3.6, x1: 4.6, z1: -3.1 });   // the workbench under the job board
  return L;
};
// a day at home: walk around, pet the cat, buy things, end the day at the calendar
B.modes.home = {
  stillSun: true,
  enter(g) {
    const L = g.level;
    g.particles.clear();
    g.mower.place(L.start); g.mower.fuel = Math.max(g.mower.fuel, 0);
    g.walker = g.walker || new B.Walker(); g.control = 'foot';
    g.walker.place(1.6, 1.6, Math.PI);
    g.day = new B.DayClock(L.season, g.opts.sunStart !== undefined ? g.opts.sunStart : 0.88);
    g.job = { phase: 'home', grow: 1, t: 0, doneT: 0, progress: 1 };
    g.contract = null;
    g.cat = g.cat || new B.Cat(0, 0, 77);
    g.cat.x = 1.1; g.cat.z = -2.0; g.cat.a = 0.6; g.cat.v = 0; g.cat.state = 'sit'; g.cat.t = 2;
    if (L.season === 'winter' && g.owned.includes('catBed')) { const b = B.furniture.item('catBed'); g.cat.x = b.x; g.cat.z = b.z; g.cat.state = 'sleep'; g.cat.t = 20; g.cat.a = 1.2; }
    g.camera.near = 0.8;
    g.near = null;
  },
  update(g, dt, input) {
    const L = g.level, w = g.walker, room = { hx: L.lawn.hx - 0.35, hz: L.lawn.hz - 0.35 };
    w.step(dt, input.steer, room, [{ x: g.mower.x, z: g.mower.z, r: 0.6 }], false);
    w.x = B.math.clamp(w.x, -room.hx, room.hx); w.z = B.math.clamp(w.z, -room.hz, room.hz);
    B.pushOutRects(w, L.rects, w.radius);
    const bed = g.owned.includes('catBed') ? B.furniture.item('catBed') : null;
    g.cat.step(dt, { lawn: room, bed, winter: L.season === 'winter' }, w, L.rects);
    if (g.cat.purr > 0 && g.rng.chance(g.cat.eat > 0 ? 0.2 : 0.08)) g.particles.spawn(g.cat.x, g.cat.z, 0, 0, g.rng.chance(0.5) ? [0.95, 0.55, 0.6] : [0.98, 0.78, 0.8], 2);
    // what is within reach: the wall spots, then the cat, then an empty place to buy for
    let near = null;
    for (const s of L.home.spots) if (Math.hypot(w.x - s.x, w.z - s.z) < 1.0 && (s.id !== 'board' || g.canTakeAnother)) near = s.id;
    if (!near && Math.hypot(w.x - g.cat.x, w.z - g.cat.z) < 1.1 && g.cat.purr <= 0) near = 'cat';
    if (!near) {
      let best = 1.3;
      for (const f of B.furniture.forSale(g.owned)) {
        const q = B.furniture.rect(f), dx = Math.max(q.x0 - w.x, 0, w.x - q.x1), dz = Math.max(q.z0 - w.z, 0, w.z - q.z1), d = Math.hypot(dx, dz);
        if (d < best) { best = d; near = 'buy:' + f.id; }
      }
    }
    if (near !== g.near) { g.near = near; g.emit('near', near); }
  },
  pet(g) { g.cat.pet(); g.emit('purr'); },
  // a treat from the shopping list: the cat eats it and purrs for a long while
  treat(g) { if (!(g.inv.treats > 0)) return false; g.inv.treats--; g.cat.treat(); g.emit('purr'); return true; },
  buy(g, id) {
    if (!B.furniture.buy(g, id)) return false;
    const owned = g.owned, L = B.levelgen.home(g.seed, g.cal.season, owned);
    g.level = L; g.levelVersion++;   // the renderer rebuilds the room with the new thing in it
    const f = B.furniture.item(id);
    for (let i = 0; i < 14; i++) g.particles.spawn(f.x, f.z, 0, 0, i % 2 ? [0.95, 0.86, 0.55] : [1, 1, 0.9], 2);
    g.near = null; return true;
  },
  overview() { return false; },
  exit(g) { g.camera.near = 1; },
};
