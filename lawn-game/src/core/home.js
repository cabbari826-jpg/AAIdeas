// core/home.js — the garage at home, where every day ends (and starts).
// The gardener walks around freely; the cat lives here. Two spots on the front
// wall do things: the tear-off calendar (end the day) and the job board.
// home(seed, season) returns LevelData like levelgen.generate, plus L.home.
B.levelgen.home = (seed, season) => {
  const r = new B.Rng(seed * 3 + 17), hx = 7, hz = 5.5;
  const G = { x: 0, z: -3.6, w: 5.2, d: 3.6, h: 2.5 };          // the garage: front wall at z = -1.8
  const front = G.z + G.d / 2;
  const L = { seed, season: season || 'summer', time: 'day', lawn: { hx, hz }, start: { x: 3.7, z: front + 0.9, a: 0.25 },
    beds: [{ x: -4.4, z: 2.6, r: 1.0 }, { x: 4.4, z: 2.6, r: 1.0 }], trees: [], rocks: [], bushes: [], pond: null, gate: { x: 0, w: 2 },
    growth: { style: 'even', base: 0.34, lean: [1, 0], patches: [] },
    rects: [{ x0: G.x - G.w / 2, z0: G.z - G.d / 2, x1: G.x + G.w / 2, z1: front }],
    home: { garage: G, front, spots: [{ id: 'calendar', x: -1.7, z: front + 0.75 }, { id: 'board', x: 1.7, z: front + 0.75 }], bowl: { x: -2.9, z: front + 0.35 } } };
  for (let i = 0; i < 10; i++) L.trees.push({ x: -20 + i * 4.4 + r.range(-0.5, 0.5), z: -hz - 3 - r.range(0, 1.5), s: r.range(1.05, 1.4), seed: r.int(1, 1e6), inLawn: false });
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) L.trees.push({ x: sx * (hx + 3.4 + r.range(0, 1.2)), z: -hz + 2 + i * 4.4, s: r.range(1.0, 1.3), seed: r.int(1, 1e6), inLawn: false });
    for (let i = 0; i < 4; i++) L.bushes.push({ x: sx * (3 + i * 2.1), y: 0.42, z: hz + 1.35, r: r.range(0.7, 0.85), seed: r.int(1, 1e6) });
    L.bushes.push({ x: sx * (G.w / 2 + 0.75), y: 0.35, z: G.z - 0.6, r: 0.6, seed: r.int(1, 1e6) });
  }
  return L;
};
// the evening (or a morning off) at home: walk, pet the cat, end the day at the calendar
B.modes.home = {
  stillSun: true,
  enter(g) {
    const L = g.level;
    g.grass.reset(); g.grass.finishStep(1e9, null); g.particles.clear();
    g.mower.place(L.start); g.mower.fuel = Math.max(g.mower.fuel, 0);
    g.walker = g.walker || new B.Walker(); g.control = 'foot';
    g.walker.place(-0.4, L.home.front + 2.2, Math.PI);
    g.day = new B.DayClock(L.season, g.opts.sunStart !== undefined ? g.opts.sunStart : 0.88);
    g.job = { phase: 'home', grow: 1, t: 0, doneT: 0, progress: 1 };
    g.contract = null;
    g.cat = g.cat || new B.Cat(-2.3, L.home.front + 0.9, 77);
    g.cat.x = -2.6; g.cat.z = L.home.front + 0.7;
    g.near = null;
  },
  update(g, dt, input) {
    const L = g.level, w = g.walker;
    w.step(dt, input.steer, { hx: L.lawn.hx - 0.4, hz: L.lawn.hz - 0.4 }, g.obstacles.concat([{ x: g.mower.x, z: g.mower.z, r: 0.55 }]), false);
    w.x = B.math.clamp(w.x, -L.lawn.hx + 0.4, L.lawn.hx - 0.4); w.z = B.math.clamp(w.z, -L.lawn.hz + 0.4, L.lawn.hz - 0.4);
    B.pushOutRects(w, L.rects, w.radius);
    g.cat.step(dt, L, w, L.rects);
    // hearts while purring
    if (g.cat.purr > 0 && g.rng.chance(0.08)) g.particles.spawn(g.cat.x, g.cat.z, 0, 0, g.rng.chance(0.5) ? [0.95, 0.55, 0.6] : [0.98, 0.78, 0.8], 2);
    // what is within reach: the two spots on the wall first, then the cat
    let near = null;
    for (const s of L.home.spots) if (Math.hypot(w.x - s.x, w.z - s.z) < 1.0 && (s.id !== 'board' || g.canTakeAnother)) near = s.id;
    if (!near && Math.hypot(w.x - g.cat.x, w.z - g.cat.z) < 1.1 && g.cat.purr <= 0) near = 'cat';
    if (near !== g.near) { g.near = near; g.emit('near', near); }
  },
  pet(g) { g.cat.pet(); g.emit('purr'); },
  overview() { return false; },
  exit() { },
};
