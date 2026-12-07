// core/pool.js — skimming a client's pool (summer, DESIGN 3). On foot beside the pool the
// gardener takes the long net: the camera looks down on the water, leaves drift about; sweep
// the net through them (it has to move, a still net catches nothing). The net holds five;
// a full net is emptied by bringing it to the bucket on the edge. All out: the water clears
// and the client pays POOL on top. Runs on top of `mow`. Rust: `struct Pool { leaves, net }`.
B.POOL_Y = 0.06;   // the water's surface
B.LEAF_COLORS = [[0.62, 0.48, 0.2], [0.72, 0.4, 0.17], [0.5, 0.52, 0.22], [0.8, 0.6, 0.24], [0.6, 0.28, 0.16]];   // summer strays and autumn reds
B.pool = {
  NET: 0.24, HOLD: 5,
  // the leaves floating in the pool, fixed per job
  leaves(L) {
    const P = L.pool, r = new B.Rng(L.seed * 13 + 9), out = [], n = r.int(9, 13);
    for (let i = 0; i < n; i++) out.push({ x: P.x + r.range(-P.hx + 0.2, P.hx - 0.2), z: P.z + r.range(-P.hz + 0.2, P.hz - 0.2), a: r.range(0, 6.28), vx: r.range(-0.04, 0.04), vz: r.range(-0.04, 0.04), c: (r.next() * B.LEAF_COLORS.length) | 0 });
    return out;
  },
  near(g) {
    const P = g.level.pool, w = g.walker;
    return !!P && !P.clean && g.control === 'foot' && Math.abs(w.x - P.x) < P.hx + 1.0 && Math.abs(w.z - P.z) < P.hz + 1.0;
  },
};
B.modes.pool = {
  enter(g) {
    const P = g.level.pool;
    g.poolUI = { net: null, last: null, held: 0, full: false, msg: null, msgT: 0, done: false, doneT: 0, netR: 0.05 };
    g.focus = { x: P.x, z: P.z + 0.5 }; g.camera.near = 0.36; g.camera.lift = 0; g.camera.flat = 1;
    g.emit('poolStart');
  },
  update(g, dt, input) {
    const U = g.poolUI, P = g.level.pool, L = g.job.poolLeaves, asp = input.aspect || 2; U.msgT = Math.max(0, U.msgT - dt);
    // the leaves drift and turn slowly, bouncing off the sides
    for (const l of L) {
      l.x += l.vx * dt; l.z += l.vz * dt; l.a += (l.vx - l.vz) * dt * 2;
      if (Math.abs(l.x - P.x) > P.hx - 0.12) { l.vx = -l.vx; l.x = P.x + Math.sign(l.x - P.x) * (P.hx - 0.12); }
      if (Math.abs(l.z - P.z) > P.hz - 0.12) { l.vz = -l.vz; l.z = P.z + Math.sign(l.z - P.z) * (P.hz - 0.12); }
    }
    if (U.done) { U.doneT += dt; if (U.doneT > 1.6) this.leave(g); return; }
    const p = input.hold && input.point ? B.floorAt(g, input.point.u, input.point.v, asp, B.POOL_Y) : null;
    U.net = p; U.netS = input.hold && input.point ? input.point : null;
    if (p) { const e = B.toScreen(g, p.x + B.pool.NET, B.POOL_Y, p.z, asp); U.netR = Math.abs(e.u - input.point.u) * asp; }
    if (p && U.last) {
      const sp = Math.hypot(p.x - U.last.x, p.z - U.last.z) / dt;
      const inWater = Math.abs(p.x - P.x) < P.hx && Math.abs(p.z - P.z) < P.hz;
      if (inWater && sp > 0.25) {
        for (let i = L.length - 1; i >= 0; i--) {
          if (Math.hypot(L[i].x - p.x, L[i].z - p.z) > B.pool.NET) continue;
          if (U.held >= B.pool.HOLD) { this.say(U, 'netFull'); break; }
          L.splice(i, 1); U.held++; g.emit('scoop');
          g.particles.spawn(p.x, p.z, 0, 0, [0.78, 0.9, 0.98], 2);
        }
      } else if (inWater && sp > 0.02 && U.held < B.pool.HOLD) {   // a slow net only pushes them along
        for (const l of L) if (Math.hypot(l.x - p.x, l.z - p.z) < B.pool.NET * 1.4) { l.vx += (p.x - U.last.x) / dt * 0.05; l.vz += (p.z - U.last.z) / dt * 0.05; }
      }
      // the bucket on the edge: shake the net out
      const bk = P.bucket;
      if (U.held > 0 && Math.hypot(p.x - bk.x, p.z - bk.z) < 0.45) { U.held = 0; g.emit('rustle'); this.say(U, 'emptied'); }
    }
    U.full = U.held >= B.pool.HOLD;
    if (U.full && U.msgT <= 0) this.say(U, 'netFull');
    U.last = p;
    if (!L.length && U.held === 0) { U.done = true; U.doneT = 0; P.clean = true; g.levelVersion++; g.emit('poolClean'); }
  },
  say(U, id) { U.msg = id; U.msgT = 1.5; },
  leave(g) { g.focus = null; g.camera.near = 1; g.camera.lift = 0; g.camera.flat = 1; g.poolUI = null; g.popMode(); },
  overview() { return false; },
  exit() { },
};
