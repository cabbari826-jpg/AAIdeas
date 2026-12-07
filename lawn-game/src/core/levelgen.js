// core/levelgen.js — procedural job sites. generate(seed) returns plain data
// (no engine objects), so the same description feeds physics, the grass field,
// the mesh builder and, later, a save file. Deterministic per seed.
//
// LevelData {
//   seed, season: 'summer'|'autumn'|'winter'|'spring', time: 'day'|'night',
//   lawn: {hx, hz},                       half-size of the work area (metres)
//   start: {x, z, a},                     mower start pose
//   beds:  [{x, z, r}],                   flower beds (owner penalises damage)
//   trees: [{x, z, s, seed, inLawn}],     trees; inLawn ones are obstacles
//   rocks: [{x, z, r, seed}],             rocks in the grass (hazards)
//   bushes:[{x, y, z, r, seed}],          decoration outside the lawn
//   pond:  {x, z, rx, rz} | null,
//   pool:  {x, z, hx, hz, bucket:{x, z}} | null   a swimming pool to skim (summer)
//   kind:  'mow' | 'leaves' (autumn: tarps [{x, z}], bin {x, z}) | 'snow' (winter: kitten {x, z} once)
//   gate:  {x, w}                          gap in the near fence
//   pattern: {kind:'stripes'|'checks', w} | null   the client wants the lawn rolled in a pattern (lanes w metres)
//   pitch: true for a football pitch (white lines, goals at both ends, nothing planted)
//   growth:{style, base, lean, patches:[{x, z, r, h}]}
//          how overgrown the lawn is: style 'swirl'|'tussock'|'patchy'|'laid'|'meadow',
//          base height (m), wind-laid direction, knee-high patches (h in m)
// }
B.levelgen = (() => {
  function generate(seed, opts = {}) {
    const r = new B.Rng(seed);
    // yards differ in size and shape: small town gardens to long country lawns
    let hx = Math.round(r.range(7.5, 13) * 2) / 2, hz = Math.round(r.range(5.5, 9) * 2) / 2;
    if (opts.size === 'large' || (opts.offer && opts.offer.premium)) { hx = Math.max(hx, 12.5); hz = Math.max(hz, 8.5); }   // the trusted gardener's estate
    if (opts.kind === 'leaves' || (!opts.kind && opts.season === 'autumn' && new B.Rng(seed * 5 + 2).chance(0.55))) { hx = Math.min(hx, 8.5); hz = Math.min(hz, 6); }   // leaf jobs: town gardens
    const ofr = opts.offer || {}, pitch = !!(opts.pitch || ofr.pitch);
    if (pitch) { hx = 13; hz = 8.5; }   // a town's small pitch: the size of a big estate
    const gx = pitch ? 0 : Math.round(r.range(-hx + 3, hx - 3) * 2) / 2;   // the gate (and where the mower starts)
    const L = { seed, season: opts.season || 'summer', time: opts.time || ofr.time || 'day', starry: !!(opts.starry || ofr.starry), lawn: { hx, hz },
      start: { x: gx, z: hz - 1.0, a: Math.PI }, beds: [], trees: [], rocks: [], bushes: [], pond: null, gate: { x: gx, w: 2 } };
    const solid = [];   // things the mower must not overlap, for placement
    const free = (x, z, rad) => solid.every(o => Math.hypot(x - o.x, z - o.z) > rad + o.r) &&
      Math.hypot(x - L.start.x, z - L.start.z) > rad + 2.2;
    const add = (list, o, rad) => { list.push(o); solid.push({ x: o.x, z: o.z, r: rad }); };
    // somewhere free inside the lawn, at least `edge` metres from the fence
    const spot = (rad, edge) => {
      for (let k = 0; k < 40; k++) {
        const x = r.range(-hx + edge, hx - edge), z = r.range(-hz + edge, hz - edge - 0.5);
        if (free(x, z, rad)) return [x, z];
      }
      return null;
    };
    // what the owner planted: a few layouts, each placed differently every time
    const layout = pitch ? 'pitch' : ['open', 'orchard', 'garden', 'mixed', 'formal'][r.int(0, 4)];
    const nBeds = { open: r.int(0, 1), orchard: r.int(0, 1), garden: r.int(2, 4), mixed: r.int(1, 2), formal: 2 }[layout];
    const nTrees = { open: r.int(0, 1), orchard: r.int(3, 5), garden: r.int(0, 1), mixed: r.int(1, 3), formal: 0 }[layout];
    if (layout === 'formal') {   // a mirrored pair of beds on the axis of the gate, as in a manor garden
      const bx = Math.min(hx - 2.5, hx * r.range(0.35, 0.5)), bz = r.range(-hz * 0.4, 0), br = r.range(1.0, 1.3);
      for (const s of [-1, 1]) add(L.beds, { x: s * bx, z: bz, r: br }, br + 0.5);
      if (r.chance(0.6)) for (const s of [-1, 1]) if (free(s * (hx - 2), -hz + 2, 1.2)) add(L.trees, { x: s * (hx - 2), z: -hz + 2, s: r.range(0.9, 1.1), seed: r.int(1, 1e6), inLawn: true }, 1.2);
    } else if (pitch) {   // goals on the two short ends: their nets sit on the grass and block it
      L.pitch = true; L.rects = []; L.goals = [];
      for (const sx of [-1, 1]) { const x0 = sx * hx, x1 = sx * (hx - 0.45); L.goals.push({ x: sx * (hx - 0.35), z: 0, sx }); L.rects.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: -1.72, z1: 1.72 }); }
    } else {
      for (let i = 0; i < nBeds; i++) { const br = r.range(0.8, 1.6), p = spot(br + 0.6, br + 1.4); if (p) add(L.beds, { x: p[0], z: p[1], r: br }, br + 0.6); }
      for (let i = 0; i < nTrees; i++) { const p = spot(1.3, 1.8); if (p) add(L.trees, { x: p[0], z: p[1], s: r.range(0.8, 1.15), seed: r.int(1, 1e6), inLawn: true }, 1.3); }
    }
    L.layout = layout;
    // what the job is: autumn brings leaf jobs, winter only snow (own dice, as the pool)
    L.kind = pitch ? 'mow' : opts.kind || (L.season === 'winter' ? 'snow' : L.season === 'autumn' && new B.Rng(seed * 5 + 2).chance(0.55) ? 'leaves' : 'mow');
    L.pattern = B.levelgen.patternFor(seed, L, opts.pattern !== undefined ? opts.pattern : ofr.pattern);
    if (L.kind === 'leaves') {
      const rt = new B.Rng(seed * 5 + 3); L.tarps = [];
      for (let k = 0; k < 60 && L.tarps.length < 2; k++) { const x = rt.range(-hx + 2, hx - 2), z = rt.range(-hz + 2, hz - 2.5); if (free(x, z, 1.4) && L.tarps.every(t => Math.hypot(t.x - x, t.z - z) > hx * 0.7)) { L.tarps.push({ x, z }); solid.push({ x, z, r: 1.2 }); } }
      const bx = gx + (gx > 0 ? -2.2 : 2.2); L.bin = { x: bx, z: hz - 0.55 }; solid.push({ x: bx, z: hz - 0.55, r: 0.9 });
    }
    if (L.kind === 'snow' && opts.kitten) { const rk = new B.Rng(seed * 5 + 4); L.kitten = { x: 0, z: 0 }; for (let k = 0; k < 40; k++) { const x = rk.range(-hx + 2, hx - 2), z = rk.range(-hz + 2, hz - 3); if (free(x, z, 0.8)) { L.kitten = { x, z }; break; } } }
    // summer: some clients have a pool full of leaves (own dice, so the rest of the yard is unchanged)
    { const rp = new B.Rng(seed * 7 + 1), want = pitch ? false : opts.pool !== undefined ? opts.pool : L.season === 'summer' && hx >= 8.5 && rp.chance(L.lawn.hx >= 12.5 ? 0.6 : 0.35);
      if (want) for (let k = 0; k < 40; k++) {
        const ph = 1.9, pz2 = 1.1, x = rp.range(-hx + ph + 1.6, hx - ph - 1.6), z = rp.range(-hz + pz2 + 1.6, hz - pz2 - 2.6);
        if (free(x, z, ph + 0.9)) { L.pool = { x, z, hx: ph, hz: pz2, bucket: { x: x + ph + 0.55, z: z + pz2 - 0.1 } }; solid.push({ x, z, r: ph + 0.9 }); break; }
      } }
    // watering after the mowing, ordered by some spring and summer clients (core/water.js)
    const wx = opts.weather || ofr.weather; L.rainy = wx === 'rain' && L.kind === 'mow'; L.hot = wx === 'hot'; L.cloud = wx === 'rain' ? 0.45 : wx === 'cloudy' ? 0.35 : 0;
    L.water = B.water.order(L, seed, opts.water !== undefined ? opts.water : undefined);
    // a few rocks hidden in the grass
    const rocks = pitch ? 0 : r.int(0, 3);
    for (let i = 0, tries = 0; i < rocks && tries < 40; tries++) {
      const x = r.range(-hx + 1.5, hx - 1.5), z = r.range(-hz + 1.5, hz - 2.5), rad = r.range(0.25, 0.4);
      if (free(x, z, rad + 1)) { add(L.rocks, { x, z, r: rad, seed: r.int(1, 1e6) }, rad + 0.6); i++; }
    }
    // surroundings: pond behind, woods, bushes
    const fz = hz + 0.15, fx = hx + 0.15;
    if (r.chance(0.6)) L.pond = { x: r.range(-hx + 3, hx - 3), z: -hz - 3.6, rx: r.range(3.6, 4.6), rz: r.range(1.9, 2.3) };
    for (let i = 0; i < 12; i++) {
      const x = -24 + i * 4.36 + r.range(-0.6, 0.6);
      if (!L.pond || Math.abs(x - L.pond.x) > L.pond.rx + 1.6) L.trees.push({ x, z: -hz - 3.6 - r.range(0, 1.4), s: r.range(1.05, 1.4), seed: r.int(1, 1e6), inLawn: false });
      L.trees.push({ x: x + 1.5, z: -hz - 7.4 - r.range(0, 1.2), s: r.range(1.15, 1.5), seed: r.int(1, 1e6), inLawn: false });
    }
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 4; i++) L.trees.push({ x: sx * (hx + 3.6 + r.range(0, 1.5)), z: -hz + 2 + i * 4.6, s: r.range(1.0, 1.3), seed: r.int(1, 1e6), inLawn: false });
      for (let i = 0; i < 5; i++) L.bushes.push({ x: sx * (3 + i * 2.1 + r.range(0, 0.4)), y: 0.42, z: fz + 1.2 + r.range(0, 0.5), r: r.range(0.7, 0.9), seed: r.int(1, 1e6) });
      for (let i = 0; i < 4; i++) L.bushes.push({ x: sx * (fx + 1.0 + r.range(0, 0.3)), y: 0.4, z: -hz + 2 + i * 4 + r.next(), r: r.range(0.65, 0.85), seed: r.int(1, 1e6) });
      if (L.pond) for (let i = 0; i < 3; i++) L.bushes.push({ x: L.pond.x + sx * (L.pond.rx + 0.2 + r.range(0, 0.6)), y: 0.25, z: L.pond.z + r.range(-1, 1), r: r.range(0.4, 0.55), seed: r.int(1, 1e6) });
    }
    // how the grass has grown since the last cut
    const styles = ['swirl', 'tussock', 'patchy', 'laid', 'meadow'];
    const style = opts.growth || styles[r.int(0, styles.length - 1)];
    const la = r.range(0, 6.283);
    L.growth = { style: pitch ? 'swirl' : style, base: pitch ? r.range(0.3, 0.34) : r.range(0.36, 0.5), lean: [Math.cos(la), Math.sin(la)], patches: [] };
    if (ofr.restore && L.growth) { L.growth.base = 0.58; L.restore = true; }   // the club's old pitch, left to grow wild (core/intro.js)
    if (L.rainy && L.growth) L.growth.base = Math.min(0.58, L.growth.base + 0.07);   // a night of rain: everything grew
    if (L.starry) L.cypress = { x: L.pond ? L.pond.x + L.pond.rx + 1.2 : hx + 2.2, z: -hz - 2.4 };   // the flame-shaped cypress of the painting
    const tallLevel = opts.tall !== undefined ? opts.tall : r.chance(0.5);   // one patch grown as tall as a person
    const np = r.int(2, 4);   // medium patches on every lawn, sometimes one tall
    for (let i = 0, tries = 0; i < (L.kind === 'mow' && !pitch && !L.pattern ? np : 0) && tries < 30; tries++) {
      const x = r.range(-hx + 2.5, hx - 2.5), z = r.range(-hz + 2.5, hz - 3), rad = r.range(1.2, 2.2);
      if (Math.hypot(x - L.start.x, z - L.start.z) > rad + 2) { L.growth.patches.push({ x, z, r: rad, h: tallLevel && i === 0 ? r.range(1.45, 1.7) : r.range(0.7, 0.9) }); i++; }
    }
    if (ofr.client || opts.client) L.decor = B.clients.decor(ofr.client || opts.client, ofr.client ? ofr.visit || 0 : opts.visit || 0, L.season, L);   // a regular's garden
    return L;
  }
  // circles the mower collides with
  function obstacles(L) {
    const o = [];
    for (const t of L.trees) if (t.inLawn) o.push({ x: t.x, z: t.z, r: 0.42, kind: 'tree' });
    for (const b of L.beds) o.push({ x: b.x, z: b.z, r: b.r + 0.1, kind: 'bed' });
    for (const k of L.rocks) o.push({ x: k.x, z: k.z, r: k.r + 0.05, kind: 'rock' });
    for (const q of L.goals ? L.rects : []) o.push({ x: (q.x0 + q.x1) / 2, z: 0, r: 0, kind: 'goal', rect: q });
    if (L.bin) o.push({ x: L.bin.x, z: L.bin.z, r: 0.38, kind: 'bin' });
    if (L.pool) { const P = L.pool, e = 0.28; o.push({ x: P.x, z: P.z, r: 0, kind: 'pool', rect: { x0: P.x - P.hx - e, z0: P.z - P.hz - e, x1: P.x + P.hx + e, z1: P.z + P.hz + e } }); }
    return o;
  }
  // a pattern order: a pitch always wants one; some daytime mowing clients too (own dice).
  // want: undefined = the dice decide, null/false = none, 'stripes'|'checks' = that one.
  // Lanes split the lawn evenly, about 1.2 m (2.4 m on a pitch) wide.
  function patternFor(seed, L, want) {
    if (want === null || want === false || L.kind !== 'mow' || (L.time === 'night' && !L.pitch)) return null;
    const rp = new B.Rng(seed * 11 + 5);
    let kind = typeof want === 'string' ? want : L.pitch ? (rp.chance(0.5) ? 'stripes' : 'checks') : rp.chance(0.25) ? (rp.chance(0.6) ? 'stripes' : 'checks') : null;
    if (!kind) return null;
    const lane = L.pitch ? 2.4 : 1.2, n = Math.max(2, Math.round(L.lawn.hx * 2 / lane));
    const nz = Math.max(2, Math.round(L.lawn.hz * 2 / lane));
    return { kind, w: L.lawn.hx * 2 / n, wz: L.lawn.hz * 2 / nz, n, nz };
  }
  return { generate, obstacles, patternFor };
})();
