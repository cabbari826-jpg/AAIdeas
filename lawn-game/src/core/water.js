// core/water.js — watering the lawn after it is mown (DESIGN 8h).
// Some spring and summer clients order watering on top of the mowing; any other client's
// fresh lawn can be watered for free at the end, which they remember (the rating goes up).
// The tool fits the lawn: a hose for a small or medium garden, a portable impact sprinkler
// for a big one, a self-propelled travelling sprinkler for a pitch or an estate.
// Water is an amount per grass cell (G.wet, 0..255). The renderer reads it from the cut byte
// (R): a cut cell is 255 dry and down to 255-WET_R wet, still > 127 so it still reads as cut.
// The hose runs from the client's tap at the gate to its head: the gardener's hands, or the
// sprinkler it feeds; it trails behind and pulls back in when walked back along.
// Rust: `struct Watering { tool, free, wet: Vec<u8>, dev: Option<Sprinkler>, hose: Vec<P2> }`.
B.water = {
  NEED: 0.92,          // share of the lawn that must be wet
  WET_AT: 150,         // a cell counts as wet from here (of 255)
  WET_R: 110,          // how far the cut byte drops on a soaked cell
  PER_M2: 0.05,        // the price list: watering per square metre (at least MIN)
  MIN: 8,
  RATE: { hose: 3.2, sprinkler: 4.5, rover: 7 },   // m² a second, roughly, for the client's deadline
  HOSE: { reach: 1.7, r: 0.85, rate: 420 },        // the jet lands this far ahead, this wide, this fast
  SPRINKLER: { r: 4.2, arc: 0.32, spin: 2.4, rate: 760 },
  ROVER: { r: 3.6, arc: 0.28, spin: 3.2, rate: 820, speed: 0.75 },
  // which tool a lawn needs: by its size, a pitch always the travelling one
  toolFor(L, rng) {
    if (L.pitch) return 'rover';
    const area = L.lawn.hx * L.lawn.hz * 4;
    return area < 330 ? 'hose' : area >= 450 && rng && rng.chance(0.5) ? 'rover' : 'sprinkler';
  },
  // does this client order watering (own dice, so the rest of the yard is unchanged)
  order(L, seed, want) {
    if (L.kind !== 'mow' || L.time === 'night' || (L.season !== 'spring' && L.season !== 'summer')) return null;
    const r = new B.Rng(seed * 13 + 9), tool = this.toolFor(L, r);
    if (want !== undefined) return want ? (typeof want === 'string' ? want : tool) : null;
    return r.chance(L.pitch || L.hot ? 0.6 : L.rainy ? 0.1 : 0.3) ? tool : null;   // hot days: more watering, after rain: hardly any
  },
  price(area) { return Math.max(this.MIN, Math.round(area * this.PER_M2)); },
  tap(L) { const g = L.gate, x = B.math.clamp(g.x + g.w / 2 + 0.9, -L.lawn.hx + 0.5, L.lawn.hx - 0.5); return { x, z: L.lawn.hz + 0.55 }; },
  // the free watering offered on the job-done card: a mown day lawn in the green seasons
  canFree(g) {
    const j = g.job, L = g.level;
    return g.modeName === 'mow' && j.phase === 'done' && !j.water && !L.water && !j.sunset && !j.drift && L.kind === 'mow' && L.time !== 'night'
      && (L.season === 'spring' || L.season === 'summer');
  },
  start(g, free) {
    const j = g.job, G = g.grass, L = g.level, tool = L.water || this.toolFor(L, new B.Rng(L.seed * 13 + 9));
    // wetness picks up what the cut byte already says (a reload in the middle of watering)
    G.wet = new Uint8Array(G.nx * G.nz); let total = 0, n = 0;
    for (let k = 0; k < G.nx * G.nz; k++) {
      if (!G.cells[k * 4] || G.cells[k * 4 + 2]) continue;
      total++; const w = Math.round((255 - G.cells[k * 4]) / this.WET_R * 255); G.wet[k] = Math.min(255, w); if (G.wet[k] >= this.WET_AT) n++;
    }
    const tap = this.tap(L);
    j.water = { tool, free: !!free, n, total: Math.max(1, total), pct: 0, t: 0, tap, hose: [{ x: tap.x, z: tap.z }], ctx: null,
      dev: tool === 'hose' ? null : { state: 'carried', x: 0, z: 0, a: 0, spin: 0 } };
    j.phase = 'water'; j.doneT = 0;
    if (g.control !== 'foot') B.modes.mow.dismount(g);
    this.progress(g); g.emit('waterStart', tool);
  },
  progress(g) { const W = g.job.water; W.pct = Math.min(1, W.n / W.total / this.NEED); return W.pct; },
  // add water to every cell within r of (x, z); with arc, only those in the jet's direction(s)
  wet(g, x, z, r, amt, spin, arc, twin) {
    const G = g.grass, W = g.job.water, c = G.cell, A = this.WET_AT;
    const i0 = Math.max(0, Math.floor((x - r + G.hx) / c)), i1 = Math.min(G.nx - 1, Math.floor((x + r + G.hx) / c));
    const j0 = Math.max(0, Math.floor((z - r + G.hz) / c)), j1 = Math.min(G.nz - 1, Math.floor((z + r + G.hz) / c));
    let ch = 0;
    for (let jj = j0; jj <= j1; jj++) for (let ii = i0; ii <= i1; ii++) {
      const q = jj * G.nx + ii, k = q * 4;
      if (!G.cells[k] || G.cells[k + 2] || G.wet[q] >= 255) continue;
      const [cx, cz] = G.center(ii, jj), dx = cx - x, dz = cz - z, d2 = dx * dx + dz * dz;
      if (d2 > r * r) continue;
      if (arc) { let da = Math.abs(B.math.wrapAngle(Math.atan2(dx, dz) - spin)); if (twin) da = Math.min(da, Math.PI - da); if (da > arc) continue; }
      const before = G.wet[q], after = Math.min(255, before + Math.round(amt * (1 - 0.35 * Math.sqrt(d2) / r)));
      G.wet[q] = after; G.cells[k] = 255 - Math.round(after / 255 * this.WET_R); ch++;
      if (before < A && after >= A) W.n++;
    }
    if (ch) G.dirty = true;
  },
  // the hose: a trail of points from the tap to its head; walking back along it pulls it in
  trail(W, hx, hz) {
    const H = W.hose, last = H[H.length - 1];
    for (let i = H.length - 2; i >= 1; i--) if (Math.hypot(H[i].x - hx, H[i].z - hz) < 0.45) { H.length = i + 1; return; }
    if (Math.hypot(last.x - hx, last.z - hz) > 0.75) { H.push({ x: hx, z: hz }); if (H.length > 40) H.splice(1, 1); }
  },
  head(g) { const W = g.job.water, w = g.walker, D = W.dev; return D && D.state !== 'carried' ? D : w; },
  update(g, dt, input) {
    const j = g.job, W = j.water, w = g.walker, m = g.mower, D = W.dev, P = g.particles;
    W.t += dt;
    const obs = g.obstacles.concat([{ x: m.x, z: m.z, r: 0.55 }], D && D.state !== 'carried' ? [{ x: D.x, z: D.z, r: 0.35 }] : []);
    w.step(dt, input.steer, g.level.lawn, obs, false);
    const drop = () => g.rng.chance(0.5) ? [0.62, 0.78, 0.92] : [0.82, 0.9, 0.98];
    if (W.tool === 'hose') {   // the jet lands a little ahead of the gardener, wherever they face
      const H = this.HOSE, tx = w.x + w.fx * H.reach, tz = w.z + w.fz * H.reach;
      this.wet(g, tx, tz, H.r, H.rate * dt);
      for (let i = 0; i < 2; i++) P.spray(w.x + w.fx * 0.45, 0.95, w.z + w.fz * 0.45, w.fx * 3.1, 1.2, w.fz * 3.1, drop(), 1, 0.45);
    } else if (D.state === 'carried') { D.x = w.x + w.fx * 0.55; D.z = w.z + w.fz * 0.55; D.a = w.a; }
    else if (D.state === 'placed' || D.state === 'run') {
      const S = W.tool === 'rover' ? this.ROVER : this.SPRINKLER;
      if (D.state === 'run') {   // the travelling sprinkler crawls on along its line until the lawn ends or something is in the way
        const nx = D.x + Math.sin(D.a) * S.speed * dt, nz = D.z + Math.cos(D.a) * S.speed * dt, L = g.level.lawn;
        const blocked = Math.abs(nx) > L.hx - 0.5 || Math.abs(nz) > L.hz - 0.5 || g.obstacles.some(o => o.rect ? nx > o.rect.x0 - 0.4 && nx < o.rect.x1 + 0.4 && nz > o.rect.z0 - 0.4 && nz < o.rect.z1 + 0.4 : Math.hypot(nx - o.x, nz - o.z) < o.r + 0.4);
        if (blocked) { D.state = 'stopped'; g.emit('setDown'); } else { D.x = nx; D.z = nz; }
      }
      if (D.state !== 'stopped') {
        D.spin = B.math.wrapAngle(D.spin + S.spin * dt);
        // the jet's sweep is applied 20 times a second (a weak phone does a third of the work;
        // the jet moves less than its own width between two sweeps, so nothing is skipped)
        D.acc = (D.acc || 0) + dt;
        if (D.acc >= 0.05) { this.wet(g, D.x, D.z, S.r, S.rate * D.acc, D.spin, S.arc, W.tool === 'rover'); D.acc = 0; }
        const arms = W.tool === 'rover' ? [D.spin, D.spin + Math.PI] : [D.spin];
        for (const a of arms) for (let i = 0; i < 2; i++) { const v = S.r * g.rng.range(0.55, 1.05); P.spray(D.x, 0.5, D.z, Math.sin(a) * v * 1.25, 2.2, Math.cos(a) * v * 1.25, drop(), 1, 0.9); }
      }
    }
    const h = this.head(g); this.trail(W, h.x, h.z);
    W.ctx = this.ctx(g);
    if (this.progress(g) >= 1) this.finish(g);
    else if (B.overtime.over(g)) { j.sunset = true; this.finish(g); }   // the sun set: the client pays for what got wet
  },
  // the one context button while watering
  ctx(g) {
    const W = g.job.water, D = W.dev, w = g.walker; if (!D) return null;
    if (D.state === 'carried') return W.tool === 'rover' ? 'wRun' : 'wPlace';
    return Math.hypot(w.x - D.x, w.z - D.z) < 1.6 ? 'wTake' : null;
  },
  act(g, id) {
    const W = g.job.water, D = W.dev, w = g.walker; if (!D || g.job.phase !== 'water') return false;
    if ((id === 'wPlace' || id === 'wRun') && D.state === 'carried') {
      D.x = w.x + w.fx * 0.9; D.z = w.z + w.fz * 0.9; D.a = w.a; D.state = id === 'wRun' ? 'run' : 'placed';
      const L = g.level.lawn; D.x = B.math.clamp(D.x, -L.hx + 0.3, L.hx - 0.3); D.z = B.math.clamp(D.z, -L.hz + 0.3, L.hz - 0.3);
      g.emit('setDown'); return true;
    }
    if (id === 'wTake' && D.state !== 'carried' && Math.hypot(w.x - D.x, w.z - D.z) < 1.6) { D.state = 'carried'; g.emit('click'); return true; }
    return false;
  },
  // done (or the sun set, or a free watering stopped early): an order is settled with the job;
  // a free one only earns the client's thanks if most of the lawn got water
  finish(g) {
    const j = g.job, W = j.water; W.done = true; if (W.dev) W.dev.state = 'carried';
    if (W.free) {
      j.phase = 'done'; j.doneT = 1.0;
      if (W.pct >= 0.6) { j.thanks = true; B.reputation.add(g, 5); g.emit('thanks'); }
      return;
    }
    j.watered = W.pct; j.phase = 'done'; j.doneT = 0;
    B.modes.mow.settle(g, Math.min(1, g.day.frac));
    g.emit('done', { time: j.t, payout: j.payout });
  },
};
B.Particles.prototype.spray = function (x, y, z, vx, vy, vz, color, size, life) {
  if (this.list.length >= this.max) return;
  const r = this.rng;
  this.list.push({ x, y, z, vx: vx * r.range(0.8, 1.15) + r.range(-0.25, 0.25), vy: vy + r.range(-0.4, 0.6), vz: vz * r.range(0.8, 1.15) + r.range(-0.25, 0.25), life: life * r.range(0.8, 1.2), c: color, s: size });
};
