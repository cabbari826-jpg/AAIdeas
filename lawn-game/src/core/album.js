'use strict';
// core/album.js — the photo album and the replay (DESIGN 8o, 0.35).
// While you mow, the mower's path is noted a few times a second (x, z in 5 cm steps). A five-star
// job goes into the album by itself; any other can be kept with a button on the result card.
// An entry is the board card (to grow the same lawn again), the day, stars, pay and the path:
// the "before" photo is the lawn as it was, the "after" is the path laid over it, and the replay
// cuts the same lawn again along the same path in a few seconds. Deterministic, no rendering here.
// Rust: `struct Entry { offer, day, stars, pay, path: Vec<i16> }`, `fn step(&mut Replay, dt)`.
B.album = {
  EVERY: 0.2, MAX_PTS: 3000, MAX: 24, PLAY: 8,
  // a sample every EVERY seconds of mowing (riding only)
  note(g, j, m, dt) {
    if (j.replay || !g.opts.offer) return;
    j.pathT = (j.pathT || 0) + dt; if (j.pathT < this.EVERY) return; j.pathT = 0;
    const p = j.path || (j.path = []); if (p.length >= this.MAX_PTS * 2) return;
    p.push(Math.round(m.x * 20), Math.round(m.z * 20));
  },
  entry(g) {
    const j = g.job, o = g.opts.offer, P = j.payout || { total: 0 };
    const offer = JSON.parse(JSON.stringify(o));
    return { seed: g.seed, offer, day: g.cal.day, stars: j.stars || 0, pay: P.total, r: g.mower.cutRadius, full: g.grass.progress >= 0.98, path: (j.path || []).slice() };
  },
  saved(g) { return !!(g.job && g.job.inAlbum); },
  can(g) { const j = g.job; return !!(j && j.phase === 'done' && !j.replay && !j.drift && g.opts.offer && j.path && j.path.length > 8); },
  keep(g) {
    if (!this.can(g) || g.job.inAlbum) return false;
    g.album = g.album || []; g.album.push(this.entry(g)); g.job.inAlbum = true;
    if (g.album.length > this.MAX) g.album.splice(g.album.findIndex(e => e.stars < 5) >= 0 ? g.album.findIndex(e => e.stars < 5) : 0, 1);   // the oldest non-five-star page goes first
    return true;
  },
  // called when a job is settled: five stars keep themselves
  settled(g) { if (g.job.stars >= 5) this.keep(g); },
  // the replay: the lawn grows back, the mower drives the path again, PLAY seconds in all
  start(g, e) {
    const j = g.job; e = e || this.entry(g);
    g.grass.reset(); g.particles.clear();
    j.replay = { path: e.path, i: 0, f: 0, rate: Math.max(5, e.path.length / 2 / this.PLAY), r: e.r || g.mower.cutRadius, album: !!g.opts.replay, full: e.full !== false, end: false };
    j.phaseWas = j.phase; j.phase = 'done'; j.doneT = 2;
    const p = e.path; if (p.length >= 2) g.mower.place({ x: p[0] / 20, z: p[1] / 20, a: g.mower.a || 0 });
  },
  step(g, dt) {
    const R = g.job.replay, p = R.path, n = p.length / 2, m = g.mower;
    if (R.end) return;
    R.f += dt * R.rate;
    while (R.f >= 1 && R.i < n - 1) {
      R.f -= 1;
      const x0 = p[R.i * 2] / 20, z0 = p[R.i * 2 + 1] / 20, x1 = p[R.i * 2 + 2] / 20, z1 = p[R.i * 2 + 3] / 20;
      const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz), k = Math.max(1, Math.ceil(d / 0.15));
      if (d > 0.02) m.a = Math.atan2(dx / d, dz / d);
      const fx = m.fx, fz = m.fz;
      for (let s = 1; s <= k; s++) { const x = x0 + dx * s / k, z = z0 + dz * s / k; g.grass.cutCircle(x + fx * 0.15, z + fz * 0.15, R.r, fx, fz, null, 99, true); }
      m.x = x1; m.z = z1; R.i++;
    }
    if (R.i >= n - 1) { R.end = true; if (R.full) g.grass.finishStep(1e9, () => {}); g.emit('replayEnd'); }
  },
  // skip to the end: the rest of the path at once
  stop(g) { const R = g.job && g.job.replay; if (R && !R.end) { R.f = 1e9; this.step(g, 0); } },
  close(g) { const R = g.job && g.job.replay; if (!R) return; g.job.replay = null; g.job.phase = g.job.phaseWas || 'done'; },
};
