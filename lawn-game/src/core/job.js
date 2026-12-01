// core/job.js — a job is a mode with phases. MowJob: play -> finishing -> done.
// New minigames (refuel, sharpen, repair) and job types (leaves, snow) plug in
// as further modes registered in B.modes with the same shape:
//   { enter(game), update(game, dt, input), overview(game), exit(game) }
B.modes = {};
B.modes.mow = {
  FINISH_AT: 0.985,
  enter(g) {
    g.grass.reset(); g.particles.clear(); g.mower.place(g.level.start);
    g.day = new B.DayClock(g.level.season, g.opts.sunStart);   // each job starts early in the morning
    g.job = { phase: 'play', t: 0, doneT: 0, milestone: 0, grow: 0, flowers: 0, spills: 0, touching: null, payout: null };
    g.mower.fuel = 0.55 + 0.35 * new B.Rng(g.seed * 13 + 5).next();   // whatever was left in the tank
    g.contract = B.contract.make(g.level, g.grass, g.day);
  },
  update(g, dt, input) {
    const j = g.job, m = g.mower, grass = g.grass;
    j.grow = Math.min(1, j.grow + dt * 0.8);
    if (j.phase === 'play') j.t += dt;
    const pw = j.phase === 'play' ? B.machine.power(m) : 1;
    // long grass is heavy work: slower, thirstier
    const hh = grass.heightAt(m.x + m.fx * 0.6, m.z + m.fz * 0.6);
    j.load = B.math.lerp(j.load || 1, Math.max(1, hh / 0.45), 1 - Math.exp(-dt * 5));
    const steer = { x: input.steer.x, y: input.steer.y, mag: input.steer.mag * pw / (1 + 0.7 * (j.load - 1)) };
    const hit = m.step(dt, steer, g.level.lawn, g.obstacles, j.phase === 'play' && pw > 0);
    if (j.phase === 'play') B.machine.step(g, m, dt, j.load);
    if (hit && hit !== j.touching) {               // a new contact, not leaning on the same thing
      g.emit('bump', hit);
      if (hit.kind === 'bed' && j.phase === 'play' && Math.abs(m.v) > 0.6) { j.flowers++; g.emit('flowers', j.flowers); }
    }
    j.touching = hit;
    const clip = (x, z) => g.particles.spawn(x, z, -m.fx * 1.5 + m.fz * 1.2, -m.fz * 1.5 - m.fx * 1.2, B.CLIP_COLORS[(g.rng.next() * 4) | 0], g.rng.chance(0.25) ? 2 : 1);
    if (j.phase === 'play') {
      grass.cutCircle(m.x + m.fx * 0.15, m.z + m.fz * 0.15, m.cutRadius, m.fx, m.fz, clip);
      const ms = Math.floor(grass.progress * 4);
      if (ms > j.milestone && ms < 4) { j.milestone = ms; g.emit('milestone', ms); }
      if (grass.progress >= this.FINISH_AT) { j.phase = 'finishing'; g.emit('finishing'); }
    } else if (j.phase === 'finishing') {
      const left = grass.finishStep(Math.max(12, Math.ceil(grass.cuttable / 150)),
        (x, z) => g.particles.spawn(x, z, 0, 0, g.rng.chance(0.35) ? B.SPARKLE_COLOR : B.CLIP_COLORS[(g.rng.next() * 4) | 0], 1));
      if (!left) {
        j.phase = 'done'; j.doneT = 0;
        j.payout = B.contract.payout(g.contract, { flowers: j.flowers, spills: j.spills, endFrac: g.day.frac });
        g.emit('done', { time: j.t, payout: j.payout });
      }
    } else j.doneT += dt;
  },
  overview(g) { return g.job.phase !== 'play'; },
  exit() { },
};
B.CLIP_COLORS = [[0.443, 0.525, 0.29], [0.573, 0.588, 0.353], [0.322, 0.42, 0.247], [0.647, 0.541, 0.353]];
B.SPARKLE_COLOR = [0.95, 0.86, 0.55];
