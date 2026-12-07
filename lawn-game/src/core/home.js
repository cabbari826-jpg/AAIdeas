// core/home.js — the gardener's home, seen from above with the front wall cut away.
// Its plan depends on where you live (core/homes.js): the starting garage is one room
// with the mower by the roll-up door; the cottage and the house have their own rooms. The cat lives here. Things bought with
// job money appear in their places (core/furniture.js).
// home(seed, season, owned) returns LevelData like levelgen.generate, plus L.home.
B.levelgen.home = (seed, season, owned, doors = { entry: false, garage: true }, style = {}, tier = 0) => {
  const R = B.homes.room(tier), hx = R.hx, hz = R.hz;
  B.furniture.useHome(tier);
  const L = { seed, season: season || 'summer', time: 'day', lawn: { hx, hz }, start: Object.assign({}, R.start),
    beds: [], trees: [], rocks: [], bushes: [], pond: null, gate: { x: 0, w: 2 }, noGrass: true,
    growth: { style: 'even', base: 0.3, lean: [1, 0], patches: [] }, rects: [],
    home: { tier, bowl: 'empty', wallH: 2.4, owned: owned.slice(), doors: Object.assign({}, doors), style: Object.assign({}, style), walls: R.walls,
      spots: [{ id: 'calendar', x: R.calendar.x, z: -hz + 0.65 }, { id: 'board', x: R.board.x, z: -hz + 0.65 }], door: Object.assign({}, R.door), entry: Object.assign({}, R.entry) } };
  const T = B.furniture.item('table'); L.home.spots.push({ id: 'market', x: T.x, z: T.z, r: 1.05 });   // the newspaper on the table
  for (const id of owned) { const f = B.furniture.item(id); if (f && !f.low) L.rects.push(B.furniture.rect(f)); }
  L.rects.push({ x0: R.bench.x - 0.75, z0: -hz, x1: R.bench.x + 0.75, z1: -hz + 0.5 });   // the workbench under the job board
  for (const w of R.walls) L.rects.push({ x0: w.x - 0.1, z0: w.z0, x1: w.x + 0.1, z1: w.z1 });   // inner walls
  for (const q of R.solid) L.rects.push(Object.assign({}, q));                                // built-in things
  if (tier === 0) L.rects.push({ x0: 4.35, z0: 2.95, x1: 4.75, z1: 3.35 });
  return L;
};
// moving about at home and in the yard: on foot, or riding the mower (no pay, no fuel)
B.homeMove = (g, dt, input, bounds, rects) => {
  const w = g.walker, m = g.mower;
  if (g.control === 'mower') {
    m.step(dt, input.steer, { hx: bounds.hx + 0.35, hz: bounds.hz + 0.35 }, [], true);
    B.pushOutRects(m, rects, 0.55);
    w.x = m.x; w.z = m.z; B.mowers.behind(g);
  } else {
    w.step(dt, input.steer, bounds, g.mowerHere ? [{ x: m.x, z: m.z, r: 0.6 }] : [], false);
    w.x = B.math.clamp(w.x, -bounds.hx, bounds.hx); w.z = B.math.clamp(w.z, -bounds.hz, bounds.hz);
    B.pushOutRects(w, rects, w.radius);
  }
};
// where you are near a door, and whether you are walking (or driving) through it
B.doorNear = (g, doorways) => {
  const b = g.control === 'mower' ? g.mower : g.walker;
  for (const d of doorways) {
    const dist = Math.hypot(b.x - d.x, b.z - d.z);
    if (g.control === 'mower' && d.id === 'entry') continue;                // the mower only fits the garage door
    const into = Math.sin(b.a) * d.nx + Math.cos(b.a) * d.nz;   // heading out through it, not just standing by
    if (g.doors[d.id] && dist < d.pass && (b.v || 0) > 0.05 && into > 0.5) return { through: d };
    if (dist < d.reach) return { near: d };
  }
  return {};
};
// a day at home: walk around, pet the cat, buy things, end the day at the calendar
B.modes.home = {
  stillSun: true,
  // the two ways out: the front door (back wall) and the roll-up garage door (right wall)
  doorways(L) { const E = L.home.entry, D = L.home.door; return [{ id: 'entry', x: E.x, z: -L.lawn.hz + 0.35, nx: 0, nz: -1, reach: 1.2, pass: 0.45, out: { walker: [-2.0, -2.3, 0] } },
    { id: 'garage', x: L.lawn.hx - 0.4, z: D.z, nx: 1, nz: 0, reach: 1.6, pass: 0.75, out: { walker: [2.2, -1.7, 0], mower: [2.2, -1.6, 0] } }]; },
  enter(g) {
    const L = g.level, sp = g.opts.spawn || {};
    g.particles.clear();
    g.mowerHere = g.mowerIn === 'home';
    if (g.mowerHere) g.mower.place(sp.mower ? { x: sp.mower[0], z: sp.mower[1], a: sp.mower[2] } : L.start); else g.mower.place({ x: 99, z: 99, a: 0 });
    g.walker = g.walker || new B.Walker(); g.control = sp.ride && g.mowerHere ? 'mower' : 'foot';
    const R = B.homes.room(L.home.tier); B.furniture.useHome(L.home.tier);
    if (sp.from) {   // coming in from the yard: just inside the door used
      if (sp.from === 'entry') sp.walker = [L.home.entry.x, -L.lawn.hz + 1.0, 0];
      else { sp.walker = [L.lawn.hx - 1.1, L.home.door.z, -Math.PI / 2]; sp.mower = [L.lawn.hx - 1.4, L.home.door.z, -Math.PI / 2]; }
    }
    if (g.mowerHere && sp.mower) g.mower.place({ x: sp.mower[0], z: sp.mower[1], a: sp.mower[2] });
    const wp = sp.walker || [R.spawn[0], R.spawn[1], Math.PI]; g.walker.place(wp[0], wp[1], wp[2]);
    g.day = new B.DayClock(L.season, g.opts.sunStart !== undefined ? g.opts.sunStart : 0.88);
    g.job = { phase: 'home', grow: 1, t: 0, doneT: 0, progress: 1 };
    g.contract = null;
    g.cat = g.cat || new B.Cat(0, 0, 77);
    g.cat.x = R.cat[0]; g.cat.z = R.cat[1]; g.cat.a = 0.6; g.cat.v = 0; g.cat.state = 'sit'; g.cat.t = 2;
    if (L.season === 'winter' && g.owned.includes('catBed')) { const b = B.furniture.item('catBed'); g.cat.x = b.x; g.cat.z = b.z; g.cat.state = 'sleep'; g.cat.t = 20; g.cat.a = 1.2; }
    // the ginger kitten from the snow (DESIGN 7): lives here too, grows over the year;
    // wary of the big cat at first, friends after two weeks. A note the first evenings.
    if (g.kitten) {
      g.kit = g.kit || new B.Cat(0, 0, 91); g.kit.radius = 0.16;
      g.kit.x = R.cat[0] + 0.9; g.kit.z = R.cat[1] + 0.3; g.kit.state = 'sit'; g.kit.t = 3; g.kit.v = 0;
      const age = g.cal.day - g.kitten.day, told = g.kitten.told = g.kitten.told || {};
      const note = !told.home ? 'home' : age >= 14 && !told.friends ? 'friends' : age >= 120 && !told.young ? 'young' : age >= 300 && !told.grown ? 'grown' : null;
      if (note) { told[note] = true; g.homeNote = note; g.homeNoteT = g.time; }
    }
    g.camera.near = B.homes.camNear(L);
    g.near = null;
  },
  // how big the kitten is by now: 0 kitten, 1 young cat, 2 grown
  kitAge(g) { const a = g.cal.day - g.kitten.day; return a < 120 ? 0 : a < 300 ? 1 : 2; },
  petKit(g) { g.kit.pet(); g.emit('purr'); },
  update(g, dt, input) {
    const L = g.level, w = g.walker, room = { hx: L.lawn.hx - 0.35, hz: L.lawn.hz - 0.35 };
    B.homeMove(g, dt, input, room, L.rects);
    const bed = g.owned.includes('catBed') ? B.furniture.item('catBed') : null, bowl = this.bowl(g);
    g.cat.step(dt, { lawn: room, bed, winter: L.season === 'winter', bowl, food: g.bowl === 'full', hungry: g.bowl === 'empty' }, w, L.rects);
    if (g.kit) {   // wary: keeps to the gardener; friends: trots after the big cat
      const friends = g.cal.day - g.kitten.day >= 14;
      g.kit.step(dt, { lawn: room, bed: null, winter: false, bowl: null, food: false, hungry: false }, friends && g.kit.rng.next() < 0.6 ? g.cat : w, L.rects);
      if (!friends && Math.hypot(g.kit.x - g.cat.x, g.kit.z - g.cat.z) < 0.7) { g.kit.state = 'walk'; g.kit.t = 1.5; g.kit.tx = g.kit.x + (g.kit.x - g.cat.x) * 2; g.kit.tz = g.kit.z + (g.kit.z - g.cat.z) * 2; }
    }
    if (g.cat.ate) { g.cat.ate = false; g.bowl = 'eaten'; this.rebuild(g); g.emit('catAte'); }
    if (g.cat.meow) { g.cat.meow = false; g.emit('meow'); g.particles.spawn(g.cat.x, g.cat.z, 0, 0.3, [0.98, 0.9, 0.7], 2); }
    if (g.cat.purr > 0 && g.rng.chance(g.cat.eat > 0 ? 0.2 : 0.08)) g.particles.spawn(g.cat.x, g.cat.z, 0, 0, g.rng.chance(0.5) ? [0.95, 0.55, 0.6] : [0.98, 0.78, 0.8], 2);
    // through an open door: out into the yard
    const dn = B.doorNear(g, this.doorways(L));
    if (dn.through) { g.goYard(dn.through.out, g.control === 'mower'); return; }
    // what is within reach: a door, the wall spots, the mower, the cat, an empty place to buy for
    let near = null;
    if (g.control === 'mower') near = 'getOff';
    else {
      for (const s of L.home.spots) if (Math.hypot(w.x - s.x, w.z - s.z) < (s.r || 1.0) && (s.id !== 'board' || g.canTakeAnother)) near = s.id;
      // the mower comes before the door: parked in a doorway it must never lock you out of it
      if (!near && g.mowerHere && Math.hypot(w.x - g.mower.x, w.z - g.mower.z) < 1.3) near = 'mount';
      // the empty bowl stands near the entry door: right beside it, the bowl wins
      if (!near && g.bowl === 'empty') { const b = this.bowl(g); if (Math.hypot(w.x - b.x, w.z - b.z) < 0.65) near = g.inv.catFood > 0 ? 'feed' : 'noFood'; }
      if (!near && dn.near) near = 'door:' + dn.near.id;
      { const u = B.story.spot(g); if (!near && u && Math.hypot(w.x - u.x, w.z - u.z) < 1.2) near = 'uncle'; }   // the uncle, his first week
      if (!near && Math.hypot(w.x - g.cat.x, w.z - g.cat.z) < 1.1 && g.cat.purr <= 0) near = 'cat';
      if (!near && g.kit && Math.hypot(w.x - g.kit.x, w.z - g.kit.z) < 0.9 && g.kit.purr <= 0) near = 'kit';
      if (!near) {   // the nearest empty place to buy for, or an owned thing to recolour
        let best = 1.3;
        const dist = f => { const q = B.furniture.rect(f); return Math.hypot(Math.max(q.x0 - w.x, 0, w.x - q.x1), Math.max(q.z0 - w.z, 0, w.z - q.z1)); };
        for (const f of B.furniture.forSale(g.owned)) { const d = dist(f); if (d < best) { best = d; near = 'buy:' + f.id; } }
        for (const id of g.owned) if (B.STYLES[id]) { const d = dist(B.furniture.item(id)) + 0.35; if (d < best && d < 0.95) { best = d; near = 'style:' + id; } }
      }
    }
    if (near !== g.near) { g.near = near; g.emit('near', near); }
  },
  // open or close a door; the room is rebuilt to show it
  toggleDoor(g, id) { g.doors[id] = !g.doors[id]; g.level.home.doors = Object.assign({}, g.doors); g.levelVersion++; g.emit('door', id); },
  mount(g) { if (g.mowerHere) { g.control = 'mower'; g.emit('mount'); } },
  getOff(g) { const m = g.mower; g.control = 'foot'; g.walker.place(m.x + Math.cos(m.a) * 0.9, m.z - Math.sin(m.a) * 0.9, m.a); g.emit('dismount'); },
  pet(g) { g.cat.pet(); g.emit('purr'); },
  play(g) { if (g.cat.asleep) return false; g.pushMode('catplay'); return true; },
  // the cat's bowl (the new one once bought); filled by hand from the bag of food
  bowl(g) { return B.furniture.item(g.owned.includes('fancyBowl') ? 'fancyBowl' : 'bowl'); },
  feed(g) { if (g.bowl !== 'empty' || !(g.inv.catFood > 0)) return false; g.inv.catFood--; g.bowl = 'full'; this.rebuild(g); g.emit('fill'); return true; },
  rebuild(g) { g.level.home.bowl = g.bowl; g.levelVersion++; },
  // the garage close-up with your own (not rented) mower: tuning and washing
  garage(g) { if (!g.mowerHere || g.gear.rented) return false; g.control = 'foot'; g.pushMode('tune'); return true; },
  // a treat from the shopping list: the cat eats it and purrs for a long while
  treat(g) { if (!(g.inv.treats > 0)) return false; g.pushMode('treat'); return true; },
  buy(g, id) {
    if (!B.furniture.buy(g, id)) return false;
    const owned = g.owned, L = B.levelgen.home(g.seed, g.cal.season, owned, g.doors, g.style, g.home);
    L.home.bowl = g.bowl;
    g.level = L; g.levelVersion++;   // the renderer rebuilds the room with the new thing in it
    const f = B.furniture.item(id);
    for (let i = 0; i < 14; i++) g.particles.spawn(f.x, f.z, 0, 0, i % 2 ? [0.95, 0.86, 0.55] : [1, 1, 0.9], 2);
    g.near = null; return true;
  },
  // the next colouring of a thing in the room; free, and the room is rebuilt to show it
  restyle(g, id) {
    if (!B.furniture.restyle(g, id)) return false;
    g.level.home.style = Object.assign({}, g.style); g.levelVersion++;
    const f = B.furniture.item(id);
    for (let i = 0; i < 8; i++) g.particles.spawn(f.x, f.z, 0, 0, B.STYLES[id][g.style[id]][0], 2);
    return true;
  },
  overview() { return false; },
  exit(g) { g.camera.near = 1; },
};

