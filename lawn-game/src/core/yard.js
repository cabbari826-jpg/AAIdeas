// core/yard.js — the gardener's own yard in front of the house. Free time: walk,
// ride the mower and practise on your own lawn (no pay, no deadline, no fuel).
// The house front has the entry door and the garage door; both open and close,
// and lead back inside. yard(seed, season, doors) returns LevelData.
B.levelgen.yard = (seed, season, doors, tier = 0, garden = []) => {
  const r = new B.Rng(seed * 5 + 3), hx = 8, hz = 6.5;
  const H = { x: 0, z: -4.9, w: 10, d: 3.2, h: 2.5 };                // the house: its front wall at z = -3.3
  const front = H.z + H.d / 2;
  const L = { seed, season: season || 'summer', time: 'day', lawn: { hx, hz }, start: { x: 2.2, z: front + 1.4, a: 0 },
    beds: [{ x: -5.2, z: 2.6, r: 1.0 }, { x: 5.2, z: 2.6, r: 1.0 }], trees: [{ x: 5.6, z: -1.2, s: 0.95, seed: r.int(1, 1e6), inLawn: true }],
    rocks: [], bushes: [], pond: null, gate: { x: 0, w: 2 },
    growth: { style: 'even', base: r.range(0.34, 0.42), lean: [1, 0], patches: [] },
    rects: [{ x0: H.x - H.w / 2, z0: H.z - H.d / 2, x1: H.x + H.w / 2, z1: front }],
    yard: { tier, house: H, front, doors: Object.assign({}, doors), entry: { x: -2.0, w: 0.95 }, garage: { x: 2.2, w: 2.6 } } };
  for (let i = 0; i < 10; i++) L.trees.push({ x: -20 + i * 4.4 + r.range(-0.5, 0.5), z: -hz - 3 - r.range(0, 1.5), s: r.range(1.05, 1.4), seed: r.int(1, 1e6), inLawn: false });
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) L.trees.push({ x: sx * (hx + 3.4 + r.range(0, 1.2)), z: -hz + 2 + i * 4.4, s: r.range(1.0, 1.3), seed: r.int(1, 1e6), inLawn: false });
    for (let i = 0; i < 4; i++) L.bushes.push({ x: sx * (3 + i * 2.1), y: 0.42, z: hz + 1.35, r: r.range(0.7, 0.85), seed: r.int(1, 1e6) });
  }
  L.decor = B.garden.decor(garden, L.yard, L.lawn);   // your own garden things (core/garden.js)
  return L;
};
B.modes.yard = {
  stillSun: true,
  doorways(L) { const Y = L.yard, f = Y.front; return [{ id: 'entry', x: Y.entry.x, z: f + 0.3, nx: 0, nz: -1, reach: 1.2, pass: 0.5, back: { from: 'entry' } },
    { id: 'garage', x: Y.garage.x, z: f + 0.4, nx: 0, nz: -1, reach: 1.7, pass: 0.85, back: { from: 'garage' } }]; },
  enter(g) {
    const L = g.level, sp = g.opts.spawn || {};
    g.grass.reset(); g.particles.clear();
    // the yard remembers what was mown; each night about 40% of the cut grass grows back
    const Y = g.yardLawn;
    if (Y && Y.cells.length === g.grass.cells.length) {
      const c = g.grass.cells, days = g.cal.day - Y.day;
      c.set(Y.cells);
      if (days > 0) for (let k = 0; k < c.length; k += 4) if (c[k] && B.math.hash2(k >> 2, g.cal.day, 77) < 1 - Math.pow(0.6, days)) c[k] = 0;
      g.grass.recount(); g.grass.dirty = true;
    }
    g.yardLawn = { day: g.cal.day, cells: g.grass.cells };   // the live field, kept between visits
    g.mowerHere = g.mowerIn === 'yard';
    if (g.mowerHere) { const p = sp.mower || g.yardMower || [L.start.x, L.start.z, L.start.a]; g.mower.place({ x: p[0], z: p[1], a: p[2] }); } else g.mower.place({ x: 99, z: 99, a: 0 });
    g.walker = g.walker || new B.Walker(); g.control = sp.ride && g.mowerHere ? 'mower' : 'foot';
    const wp = sp.walker || [0, 0, 0]; g.walker.place(wp[0], wp[1], wp[2]);
    if (g.control === 'mower') g.walker.place(g.mower.x, g.mower.z, g.mower.a);
    g.day = new B.DayClock(L.season, g.opts.sunStart !== undefined ? g.opts.sunStart : 0.88);
    g.job = { phase: 'yard', grow: 1, t: 0, doneT: 0, progress: 0 };
    g.contract = null; g.near = null; g.camera.near = 1;
  },
  update(g, dt, input) {
    const L = g.level, m = g.mower, bounds = { hx: L.lawn.hx - 0.35, hz: L.lawn.hz - 0.35 };
    B.homeMove(g, dt, input, bounds, L.rects.concat(L.beds.map(b => ({ x0: b.x - b.r * 0.8, z0: b.z - b.r * 0.8, x1: b.x + b.r * 0.8, z1: b.z + b.r * 0.8 }))));
    if (g.control === 'mower' && Math.abs(m.v) > 0.05)   // practice: the lawn gets cut, nobody pays for it
      g.grass.cutCircle(m.x + m.fx * 0.15, m.z + m.fz * 0.15, m.cutRadius, m.fx, m.fz, (x, z) => g.particles.spawn(x, z, -m.fx * 1.5, -m.fz * 1.5, B.CLIP_COLORS[(g.rng.next() * 4) | 0], 1), B.MOWER_MAX_H);
    if (g.mowerHere) g.yardMower = [m.x, m.z, m.a];
    const dn = B.doorNear(g, this.doorways(L));
    if (dn.through) { g.enterHome(dn.through.back, g.control === 'mower'); return; }
    let near = null;
    if (g.control === 'mower') near = 'getOff';
    else if (g.mowerHere && Math.hypot(g.walker.x - m.x, g.walker.z - m.z) < 1.3) near = 'mount';   // before the door (see home.js)
    else if (dn.near) near = 'door:' + dn.near.id;
    else { const u = B.story.spot(g); if (u && Math.hypot(g.walker.x - u.x, g.walker.z - u.z) < 1.3) near = 'uncle'; }
    if (near !== g.near) { g.near = near; g.emit('near', near); }
  },
  toggleDoor(g, id) { g.doors[id] = !g.doors[id]; g.level.yard.doors = Object.assign({}, g.doors); g.levelVersion++; g.emit('door', id); },
  mount(g) { B.modes.home.mount(g); },
  getOff(g) { B.modes.home.getOff(g); },
  overview() { return false; },
  exit() { },
};
