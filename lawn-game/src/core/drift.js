// core/drift.js — jobs that are not mowing: autumn leaves and winter snow (DESIGN 3, 8g).
// Both lie on the lawn as an amount per grass cell, kept in the G byte of the grass cells
// (the lawn is already short and cut on these jobs, so the stripe byte is free): 0..255 =
// 0..MAX. The renderer paints leaves or snow from it. Tools push it about:
//   blower (on foot): pushes leaves ahead of the gardener; wet ones (under STICK) stay put.
//   rake   (on foot): drags everything under it along, slower, the stubborn ones too.
//   plough (on the tractor): snow in front of the blade is shoved ahead; off the lawn it is gone.
// Leaves stage by stage: 1 blow them onto the tarps, 2 rake up what is left, 3 bag each
// pile, 4 carry the bags to the client's green bin. Snow: plough the lawn clear.
// Rust: `struct Drift { kind, total0 }`, `fn push(cells, zone, dir, rate)`.
B.DRIFT_MAX = 4;
B.drift = {
  STICK: 0.02,
  amount(G, k) { return G.cells[k * 4 + 1] / 255 * B.DRIFT_MAX; },
  set(G, k, a) { G.cells[k * 4 + 1] = Math.max(0, Math.min(255, Math.round(a / B.DRIFT_MAX * 255))); },
  // lay the leaves or the snow; the lawn is short and counted as cut
  init(g) {
    const L = g.level, G = g.grass, r = new B.Rng(L.seed * 3 + 17), snow = L.kind === 'snow';
    let tot = 0;
    for (let j = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++) {
      const k = j * G.nx + i, [x, z] = G.center(i, j);
      if (G.cells[k * 4 + 2] || (L.tarps || []).some(t => Math.hypot(x - t.x, z - t.z) < 0.7)) { G.cells[k * 4 + 1] = 0; G.cells[k * 4] = 255; continue; }
      G.cells[k * 4] = 255; G.cells[k * 4 + 3] = Math.min(G.cells[k * 4 + 3], 50);
      let a;
      if (snow) a = 0.9 + 0.25 * B.math.noise2(x * 0.3, z * 0.3) + 0.15 * Math.sin(x * 0.7 + z * 0.4);   // drifts
      else {   // leaves: thick under the trees and along the fence, scattered elsewhere
        let d = 0.18 + 0.35 * Math.max(0, B.math.noise2(x * 0.35 + 3, z * 0.35));
        for (const t of L.trees) d += 0.9 * Math.exp(-((x - t.x) ** 2 + (z - t.z) ** 2) / (t.inLawn ? 5 : 14));
        d += 0.35 * Math.exp(-(L.lawn.hz - z) * 1.2) + 0.25 * Math.exp(-(z + L.lawn.hz) * 1.2);
        a = Math.min(1.0, d * 0.55) * (0.6 + 0.4 * r.next());
      }
      this.set(G, k, a); tot += this.amount(G, k);
    }
    G.dirty = true;
    tot = this.total(G);
    const J = g.job; J.drift = { kind: L.kind, total0: tot, left: tot, stage: snow ? 'plough' : 'blow', piles: (L.tarps || []).map(t => ({ x: t.x, z: t.z, amt: 0 })), bags: [], carry: null, thrown: 0, bag: Math.max(9, tot / 8) };   // about eight bags a garden
    if (!snow) { g.control = 'foot'; g.walker.place(L.start.x + 1.2, L.start.z - 0.6, Math.PI); }
  },
  // what is still lying on the lawn
  total(G) { let s = 0; for (let k = 0; k < G.nx * G.nz; k++) s += G.cells[k * 4 + 1]; return s / 255 * B.DRIFT_MAX; },
  // push: every cell in the box ahead (reach along f, half-width w) hands `rate*dt` of what lies
  // there one step further along f; far cells first so nothing moves twice in a step.
  // Leaves landing on a tarp join its pile; snow shoved off the lawn is gone.
  push(g, x, z, fx, fz, reach, w, rate, dt, opts) {
    const G = g.grass, c = G.cell, D = g.job.drift, keep = opts.keep || 0;
    const i0 = Math.max(0, Math.floor((Math.min(x, x + fx * reach) - w + G.hx) / c)), i1 = Math.min(G.nx - 1, Math.floor((Math.max(x, x + fx * reach) + w + G.hx) / c));
    const j0 = Math.max(0, Math.floor((Math.min(z, z + fz * reach) - w + G.hz) / c)), j1 = Math.min(G.nz - 1, Math.floor((Math.max(z, z + fz * reach) + w + G.hz) / c));
    const zone = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const [cx, cz] = G.center(i, j), ax = (cx - x) * fx + (cz - z) * fz, sx = Math.abs((cx - x) * fz - (cz - z) * fx);
      if (ax < -0.05 || ax > reach || sx > w) continue;
      const k = j * G.nx + i; if (G.cells[k * 4 + 1] < 2) continue;
      zone.push([ax, k, cx, cz]);
    }
    zone.sort((a, b) => b[0] - a[0]);
    // whole bytes move, so nothing is lost or made by rounding
    let moved = 0;
    const step = opts.step || c * 1.5, C = G.cells, keepB = Math.round(keep / B.DRIFT_MAX * 255);
    for (const [, k, cx, cz] of zone) {
      const aB = C[k * 4 + 1]; if (aB <= keepB) continue;
      let mvB = Math.min(aB - keepB, Math.max(1, Math.floor(aB * Math.min(1, rate * dt))));
      const tx = cx + (fx + (opts.slant || 0) * fz) * step, tz = cz + (fz - (opts.slant || 0) * fx) * step;   // a slanted blade throws it to one side
      const pile = D.kind === 'leaves' && D.piles.find(p => Math.abs(tx - p.x) < 0.8 && Math.abs(tz - p.z) < 0.65);   // onto the tarp
      if (pile) { C[k * 4 + 1] = aB - mvB; pile.amt += mvB / 255 * B.DRIFT_MAX; moved += mvB; continue; }
      const ti = Math.floor((tx + G.hx) / c), tj = Math.floor((tz + G.hz) / c);
      if (ti < 0 || tj < 0 || ti >= G.nx || tj >= G.nz) { if (D.kind === 'snow') { C[k * 4 + 1] = aB - mvB; D.banked = (D.banked || 0) + mvB / 255 * B.DRIFT_MAX; moved += mvB; } continue; }   // leaves stop at the fence; snow goes on the bank
      // straight on, or round the side when a bed, a trunk or a full cell is in the way
      let tk = -1;
      for (const sd of [0, 1, -1, 2, -2, 4, -4]) {
        const ii = Math.floor((tx + fz * sd * c * 1.2 + G.hx) / c), jj = Math.floor((tz - fx * sd * c * 1.2 + G.hz) / c);
        if (ii < 0 || jj < 0 || ii >= G.nx || jj >= G.nz) continue;
        const q = jj * G.nx + ii; if (q === k || C[q * 4 + 2] || C[q * 4 + 1] >= 250) continue;
        tk = q; break;
      }
      if (tk < 0) { if (D.kind === 'snow') { C[k * 4 + 1] = aB - mvB; D.banked = (D.banked || 0) + mvB / 255 * B.DRIFT_MAX; moved += mvB; } continue; }   // nowhere to go: the plough rolls it up and over
      mvB = Math.min(mvB, 255 - C[tk * 4 + 1]); if (mvB <= 0) continue;
      C[k * 4 + 1] = aB - mvB; C[tk * 4 + 1] += mvB; moved += mvB;
    }
    moved = moved / 255 * B.DRIFT_MAX;
    if (moved > 0) G.dirty = true;
    return moved;
  },
  // a round patch: rate*dt of what lies there is taken away (thrown off the lawn)
  blowOut(g, x, z, r, r2, rate, dt, byHand) {
    const G = g.grass, c = G.cell, C = G.cells, D = g.job.drift; let got = 0;
    for (let jj = Math.max(0, Math.floor((z - r + G.hz) / c)); jj <= Math.min(G.nz - 1, Math.floor((z + r + G.hz) / c)); jj++)
      for (let ii = Math.max(0, Math.floor((x - r + G.hx) / c)); ii <= Math.min(G.nx - 1, Math.floor((x + r + G.hx) / c)); ii++) {
        const [cx, cz] = G.center(ii, jj); if ((cx - x) ** 2 + (cz - z) ** 2 > r * r || this.spare(D, cx, cz, byHand)) continue;
        const k = jj * G.nx + ii, b = C[k * 4 + 1]; if (!b) continue;
        const tk = Math.min(b, Math.max(1, Math.ceil(b * Math.min(1, rate * dt)))); C[k * 4 + 1] = b - tk; got += tk;
      }
    if (got) { G.dirty = true; D.banked = (D.banked || 0) + got / 255 * B.DRIFT_MAX; }
    return got / 255 * B.DRIFT_MAX;
  },
  // the kitten's little hollow: the machine keeps off it (only the shovel, by hand)
  spare(D, cx, cz, byHand) { const K = D.kitten; return K && !K.found && !byHand && Math.hypot(cx - K.x, cz - K.z) < 0.75; },
  // how much lies right in front of the plough (heavy going when a ridge builds up)
  ahead(g, x, z, fx, fz) {
    const G = g.grass, i = Math.floor((x + fx * 0.9 + G.hx) / G.cell), j = Math.floor((z + fz * 0.9 + G.hz) / G.cell);
    if (i < 0 || j < 0 || i >= G.nx || j >= G.nz) return 0;
    return this.amount(G, j * G.nx + i);
  },
  // the gentle end: the last scraps are swept up by themselves (like the mower's finish)
  sweep(g, n) {
    const G = g.grass; let left = 0, m = 0;
    for (let k = 0; k < G.nx * G.nz && m < n; k++) if (G.cells[k * 4 + 1]) { left++; G.cells[k * 4 + 1] = 0; m++; }
    if (m) G.dirty = true;
    return left;
  },
  // the job's own step (called from the mow mode): tools, stages, progress
  update(g, dt, input) {
    const j = g.job, D = j.drift, G = g.grass, w = g.walker, m = g.mower;
    if (j.phase === 'play') j.t += dt;
    if (D.kind === 'snow') {
      const busy = g.control === 'mower' && Math.abs(m.v) > 0.2 && j.phase === 'play';
      const heavy = this.ahead(g, m.x, m.z, m.fx * Math.sign(m.v || 1), m.fz * Math.sign(m.v || 1));
      j.load = B.math.lerp(j.load || 1, 1 + Math.min(1, heavy * 0.35), 1 - Math.exp(-dt * 4));
      const steer = g.control === 'mower' ? { x: input.steer.x, y: input.steer.y, mag: input.steer.mag * B.machine.power(m) / (1 + 0.5 * (j.load - 1)) } : { x: 0, y: 0, mag: 0 };
      m.step(dt, steer, g.level.lawn, g.obstacles, j.phase === 'play' && g.control === 'mower');
      if (g.control === 'mower' && j.phase === 'play') B.machine.step(g, m, dt, j.load * (m.burn || 1));
      const K = D.kitten && !D.kitten.found ? D.kitten : null;
      if (K && !K.heard && (g.control === 'mower' && Math.hypot(m.x - K.x, m.z - K.z) < 2.2 || D.left / D.total0 < 0.1)) { K.heard = true; g.emit('kittenHeard'); }
      if (busy) {   // the snow blower on the tractor's nose eats the snow ahead and throws it out of the chute
        const s = Math.sign(m.v), mv = this.blowOut(g, m.x + m.fx * s * 0.6, m.z + m.fz * s * 0.6, m.cutRadius + 0.12, 0.45, 14, dt);
        if (mv > 0 && g.rng.chance(0.8)) { const side = 1.4; g.particles.spawn(m.x + m.fz * 0.5, m.z - m.fx * 0.5, m.fz * side * 2.2 + m.fx * s, -m.fx * side * 2.2 + m.fz * s, g.rng.chance(0.5) ? [0.95, 0.96, 1] : [0.82, 0.86, 0.96], 2); }
      }
      if (g.control === 'foot') this.walk(g, dt, input, 'shovel');
    } else this.walk(g, dt, input, D.stage === 'blow' ? 'blower' : D.stage === 'rake' ? 'rake' : null);
    // progress and stages (stageT: how long ago the stage began, for the HUD's instruction)
    if (D.stage !== D.shown) { D.shown = D.stage; D.stageT = 0; } D.stageT += dt;
    if ((j.tick = (j.tick || 0) + 1) % 15 === 0) D.left = this.total(G);
    const lawnDone = Math.max(0, 1 - D.left / Math.max(1e-6, D.total0));
    if (D.kind === 'snow') {
      j.progress = lawnDone;
      if (j.phase === 'play' && lawnDone > 0.95 && !(D.kitten && !D.kitten.found)) { j.phase = 'finishing'; g.emit('finishing'); }
      if (j.phase === 'play' && D.kitten && !D.kitten.found && this.amountAt(g, D.kitten.x, D.kitten.z) < 0.15) { D.kitten.found = true; D.kitten.t = 0; g.kitten = { day: g.cal.day }; g.obstacles = g.obstacles.filter(o => o.kind !== 'kitten'); g.emit('kitten'); }
      if (D.kitten && D.kitten.found) D.kitten.t += dt;
    } else {
      if (D.stage === 'blow' && lawnDone > 0.6) { D.stage = 'rake'; g.emit('stage', 'rake'); }
      if (D.stage === 'rake' && lawnDone > 0.85) { this.sweep(g, 1e9); D.left = 0; D.stage = 'bag'; g.emit('stage', 'bag'); }
      if (D.stage === 'bag' && D.piles.every(p => p.amt <= 0.01)) { D.stage = 'bin'; g.emit('stage', 'bin'); }
      if (D.stage === 'bin' && !D.carry && D.bags.length === 0 && j.phase === 'play') { j.phase = 'finishing'; }
      const stageW = { blow: 0, rake: 0.5, bag: 0.65, bin: 0.8 }[D.stage];
      j.progress = D.stage === 'blow' ? lawnDone / 0.6 * 0.45 : D.stage === 'rake' ? 0.45 + (lawnDone - 0.6) / 0.25 * 0.2 : D.stage === 'bag' ? stageW + 0.15 * (1 - D.piles.reduce((s, p) => s + p.amt, 0) / Math.max(1, D.pileTotal || 1)) : 0.8 + 0.2 * D.thrown / Math.max(1, D.thrown + D.bags.length + (D.carry ? 1 : 0));
      if (D.stage === 'bag' && !D.pileTotal) D.pileTotal = D.piles.reduce((s, p) => s + p.amt, 0);
    }
    if (j.phase === 'finishing') {
      if (this.sweep(g, 400) === 0) { j.phase = 'done'; j.doneT = 0; j.progress = 1; B.modes.mow.settle(g, g.day.frac); g.emit('done', { time: j.t, payout: j.payout }); }
    } else if (j.phase === 'play' && B.overtime.over(g)) {
      j.phase = 'done'; j.doneT = 0; j.sunset = true; j.dark = j.ot === 'stay'; B.modes.mow.settle(g, g.day.frac, Math.max(0, Math.min(0.99, j.progress))); g.emit('done', { time: j.t, payout: j.payout, sunset: true });
    } else if (j.phase === 'done') j.doneT += dt;
    this.near(g);
  },
  amountAt(g, x, z) { const G = g.grass, i = Math.floor((x + G.hx) / G.cell), jj = Math.floor((z + G.hz) / G.cell); return i < 0 || jj < 0 || i >= G.nx || jj >= G.nz ? 0 : this.amount(G, jj * G.nx + i); },
  // on foot with a tool: walking pushes leaves (or a little snow) ahead
  walk(g, dt, input, tool) {
    const w = g.walker, j = g.job;
    if (g.control !== 'foot') return;
    w.step(dt, input.steer, g.level.lawn, g.obstacles.concat([{ x: g.mower.x, z: g.mower.z, r: 0.55 }]), false);
    w.tool = tool; w.swing = Math.max(0, w.swing - dt);
    if (j.phase !== 'play' || !tool) return;
    if (tool === 'blower') {   // the air: a cone ahead, whether walking or standing
      const mv = this.push(g, w.x + w.fx * 0.3, w.z + w.fz * 0.3, w.fx, w.fz, 2.4, 0.9, 14, dt, { keep: this.STICK, step: 0.32 });
      if (g.rng.chance(mv > 0.01 ? 0.5 : 0.1)) g.particles.spawn(w.x + w.fx * g.rng.range(0.6, 2), w.z + w.fz * g.rng.range(0.6, 2), w.fx * 2.5, w.fz * 2.5, B.LEAF_COLORS[(g.rng.next() * B.LEAF_COLORS.length) | 0], 2);
    } else if (tool === 'rake' && w.v > 0.15) {   // the rake gathers what it passes over; it goes onto the nearest heap
      const G = g.grass, D = j.drift, rr = 0.8, c = G.cell, x0 = w.x + w.fx * 0.5, z0 = w.z + w.fz * 0.5; let got = 0;
      for (let jj = Math.max(0, Math.floor((z0 - rr + G.hz) / c)); jj <= Math.min(G.nz - 1, Math.floor((z0 + rr + G.hz) / c)); jj++)
        for (let ii = Math.max(0, Math.floor((x0 - rr + G.hx) / c)); ii <= Math.min(G.nx - 1, Math.floor((x0 + rr + G.hx) / c)); ii++) {
          const [cx, cz] = G.center(ii, jj); if ((cx - x0) ** 2 + (cz - z0) ** 2 > rr * rr) continue;
          const k = jj * G.nx + ii, b = G.cells[k * 4 + 1]; if (!b) continue;
          const tk = Math.min(b, Math.max(1, Math.ceil(b * dt * 6))); G.cells[k * 4 + 1] = b - tk; got += tk;
        }
      if (got) { G.dirty = true; const p = D.piles.reduce((a, b) => Math.hypot(a.x - w.x, a.z - w.z) < Math.hypot(b.x - w.x, b.z - w.z) ? a : b); p.amt += got / 255 * B.DRIFT_MAX; if (g.rng.chance(0.3)) g.particles.spawn(x0, z0, w.fx, w.fz, B.LEAF_COLORS[(g.rng.next() * B.LEAF_COLORS.length) | 0], 1); }
    } else if (w.v > 0.15) {   // the shovel: only while walking, clears a small patch in front
      const mv = this.blowOut(g, w.x + w.fx * 0.45, w.z + w.fz * 0.45, 0.4, 0, 6, dt, true);
      if (mv > 0 && g.rng.chance(0.3)) g.particles.spawn(w.x + w.fx * 0.6, w.z + w.fz * 0.6, w.fx, w.fz, tool === 'shovel' ? [0.95, 0.96, 1] : B.LEAF_COLORS[(g.rng.next() * B.LEAF_COLORS.length) | 0], 1);
    }
  },
  // the context button on leaf jobs: bag a pile, pick up a bag, throw it in the bin
  near(g) {
    const D = g.job.drift, w = g.walker, L = g.level; let ctx = null;
    if (D.kind === 'leaves' && g.control === 'foot' && g.job.phase === 'play') {
      if (D.stage === 'bag') { const p = D.piles.find(p => p.amt > 0.01 && Math.hypot(w.x - p.x, w.z - p.z) < 1.3); if (p) ctx = 'bagPile'; }
      if (D.stage === 'bin' || D.stage === 'bag') {
        if (D.carry) { if (Math.hypot(w.x - L.bin.x, w.z - L.bin.z) < 1.2) ctx = 'binBag'; }
        else if (!ctx && D.bags.some(b => Math.hypot(w.x - b.x, w.z - b.z) < 0.9)) ctx = 'takeBag';
      }
    }
    D.ctx = ctx;
  },
  act(g) {
    const D = g.job.drift, w = g.walker, L = g.level;
    this.near(g);   // act on what is really in reach now
    if (D.ctx === 'bagPile') {   // a bag's worth goes from the pile into a new bag beside it
      const p = D.piles.find(p => p.amt > 0.01 && Math.hypot(w.x - p.x, w.z - p.z) < 1.3); if (!p) return false; const n = D.bags.filter(b => b.pile === p).length + (p.bagged || 0);
      const take = Math.min(p.amt, D.bag); p.amt -= take; if (p.amt < D.bag * 0.15) p.amt = 0;
      const a = n * 0.9 + 0.5; p.bagged = (p.bagged || 0) + 1; D.bags.push({ x: p.x + Math.cos(a) * 1.0, z: p.z + Math.sin(a) * 0.8, pile: p }); g.emit('bag'); return true;
    }
    if (D.ctx === 'takeBag' && !D.carry && D.bags.length) { let bi = 0, bd = 9; D.bags.forEach((b, i) => { const d = Math.hypot(w.x - b.x, w.z - b.z); if (d < bd) { bd = d; bi = i; } }); D.carry = D.bags.splice(bi, 1)[0]; g.emit('rustle'); return true; }
    if (D.ctx === 'binBag' && D.carry) { D.carry = null; D.thrown++; g.emit('binned'); return true; }
    return false;
  },
};
