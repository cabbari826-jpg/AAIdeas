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
    g.walker = g.walker || new B.Walker(); g.control = 'mower'; g.near = null;
    g.job = { tallHint: 0, phase: 'play', t: 0, doneT: 0, milestone: 0, grow: 0, flowers: 0, spills: 0, borrowed: 0, turbo: 0, touching: null, payout: null };
    // the can is refilled (and paid for) in the evening; nitro is bought on the shopping list
    g.mower.fuel = 0.55 + 0.35 * new B.Rng(g.seed * 13 + 5).next();   // whatever was left in the tank
    g.contract = B.contract.make(g.level, g.grass, g.day);
    const o = g.opts.offer;   // the job was picked on the board: keep the terms it showed
    if (o) { g.contract.base = o.base; g.contract.deadlineId = o.deadlineId; g.contract.deadline = B.DEADLINES.find(d => d.id === o.deadlineId).frac; }
  },
  update(g, dt, input) {
    const j = g.job, m = g.mower, grass = g.grass;
    j.grow = Math.min(1, j.grow + dt * 0.8);
    if (j.phase === 'play') j.t += dt;
    const pw = j.phase === 'play' ? B.machine.power(m) : 1;
    const onFoot = g.control === 'foot', none = { x: 0, y: 0, mag: 0 };
    // long grass is heavy work: slower, thirstier
    // sample just beyond the blade's reach (closer in it is already cut), across the deck
    const ra = m.cutRadius + 0.3; let hh = 0;
    for (const s of [-0.35, 0, 0.35]) hh = Math.max(hh, grass.heightAt(m.x + m.fx * ra + m.fz * s, m.z + m.fz * ra - m.fx * s));
    j.load = B.math.lerp(j.load || 1, Math.max(1, Math.min(3.5, hh / 0.45)), 1 - Math.exp(-dt * 5));
    // engine heat by grass height (DESIGN 8c): low grass none, medium warms, tall warms fast;
    // the turbo adds to it; low grass and idling cool it. At the top it stalls until half cooled.
    const busy = !onFoot && j.phase === 'play' && Math.abs(m.v) > 0.3, band = B.grassBand(hh);
    j.band = busy ? band : 0;
    const warm = busy ? [0, 0.12, 0.25][band] + (j.turbo > 0 ? 0.08 : 0) : 0;
    j.heat = B.math.clamp((j.heat || 0) + dt * warm - dt * (warm > 0 ? 0 : busy ? 0.02 : 0.08), 0, 1);
    if (j.heat >= 1 && !j.stall) { j.stall = true; j.stalls = (j.stalls || 0) + 1; g.emit('stall'); }
    if (j.stall && j.heat < 0.5) j.stall = false;
    const hot = j.stall ? 0 : j.heat > 0.8 ? 0.6 : 1;
    const steer = onFoot ? none : { x: input.steer.x, y: input.steer.y, mag: input.steer.mag * pw * hot / (1 + 0.7 * (j.load - 1)) };
    const px = m.x, pz = m.z;
    const hit = m.step(dt, steer, g.level.lawn, g.obstacles, j.phase === 'play' && pw > 0 && !onFoot);
    // tall grass: the mower pushes through it, slowly and hot; a gentle hint that the scythe is easier
    if (!onFoot && band === 2 && j.phase === 'play') { if (j.tallHint <= 0 && !j.tallTold) { g.emit('tooTall'); j.tallTold = true; } j.tallHint = 3; }
    j.tallHint = Math.max(0, j.tallHint - dt);
    // nitro: a short turbo; drinks fuel twice as fast
    j.turbo = Math.max(0, j.turbo - dt); m.boost = j.turbo > 0 ? 1.6 : 1;
    if (j.turbo > 0 && Math.abs(m.v) > 0.5 && g.rng.chance(0.5))
      g.particles.spawn(m.x - m.fx * 0.9, m.z - m.fz * 0.9, -m.fx * 2, -m.fz * 2, g.rng.chance(0.5) ? [0.55, 0.7, 0.95] : [0.95, 0.75, 0.45], 2);
    if (j.phase === 'play' && !onFoot) B.machine.step(g, m, dt, j.load * (j.turbo > 0 ? 2 : 1));
    if (onFoot) this.stepFoot(g, dt, input);
    j.touching = hit;
    const clip = (x, z) => g.particles.spawn(x, z, -m.fx * 1.5 + m.fz * 1.2, -m.fz * 1.5 - m.fx * 1.2, B.CLIP_COLORS[(g.rng.next() * 4) | 0], g.rng.chance(0.25) ? 2 : 1);
    if (j.phase === 'play') {
      if (!onFoot) grass.cutCircle(m.x + m.fx * 0.15, m.z + m.fz * 0.15, m.cutRadius, m.fx, m.fz, clip);
      const ms = Math.floor(grass.progress * 4);
      if (ms > j.milestone && ms < 4) { j.milestone = ms; g.emit('milestone', ms); }
      // the sun has set: the day ends here, the client pays for what was done
      if (g.day.frac >= 1) {
        j.phase = 'done'; j.doneT = 0; j.sunset = true;
        j.payout = B.contract.payout(g.contract, { flowers: j.flowers, spills: j.spills, borrowed: j.borrowed, endFrac: 1, done: grass.progress });
        j.stars = B.reputation.rate(j, false); B.reputation.add(g, j.stars);
        g.cal.money += j.payout.total; g.cal.today += j.payout.total; g.emit('done', { time: j.t, payout: j.payout, sunset: true });
      } else if (grass.progress >= this.FINISH_AT && grass.tallLeft <= 0 && !onFoot) { j.phase = 'finishing'; g.emit('finishing'); }
    } else if (j.phase === 'finishing') {
      const left = grass.finishStep(Math.max(12, Math.ceil(grass.cuttable / 150)),
        (x, z) => g.particles.spawn(x, z, 0, 0, g.rng.chance(0.35) ? B.SPARKLE_COLOR : B.CLIP_COLORS[(g.rng.next() * 4) | 0], 1));
      if (!left) {
        j.phase = 'done'; j.doneT = 0;
        j.payout = B.contract.payout(g.contract, { flowers: j.flowers, spills: j.spills, borrowed: j.borrowed, endFrac: g.day.frac });
        j.stars = B.reputation.rate(j, g.day.frac <= g.contract.deadline); B.reputation.add(g, j.stars);
        g.cal.money += j.payout.total; g.cal.today += j.payout.total;
        g.emit('done', { time: j.t, payout: j.payout });
      }
    } else j.doneT += dt;
  },
  overview(g) { return g.job.phase !== 'play'; },
  // on foot: walk; walking into tall grass swings the scythe and lays it down
  stepFoot(g, dt, input) {
    const w = g.walker, grass = g.grass;
    const ahead = grass.heightAt(w.x + w.fx * 0.5, w.z + w.fz * 0.5) > B.MOWER_MAX_H;
    w.step(dt, input.steer, g.level.lawn, g.obstacles.concat([{ x: g.mower.x, z: g.mower.z, r: 0.55 }]), ahead);
    w.swingT = Math.max(0, w.swingT - dt);
    if (ahead && w.v > 0.2 && w.swingT <= 0) {
      w.swingT = 0.55; w.swing = 1;
      const hay = [[0.62, 0.6, 0.36], [0.72, 0.66, 0.4], [0.5, 0.55, 0.3]];
      const n = grass.scythe(w.x, w.z, 1.0, w.fx, w.fz, B.SCYTHE_TO_H,
        (x, z) => g.particles.spawn(x, z, w.fz * 1.2, -w.fx * 1.2, hay[(g.rng.next() * 3) | 0], 2));
      if (n) g.emit('scythe', n);
    }
    w.swing = Math.max(0, w.swing - dt / 0.55);
  },
  // get off / on the mower (offered by the HUD as a context button)
  canDismount(g) {
    const m = g.mower;
    // any time the mower (nearly) stands still: walk off to look around, use the scythe, stretch
    return g.control === 'mower' && g.job.phase === 'play' && Math.abs(m.v) <= 0.6;
  },
  canMount(g) { return g.control === 'foot' && Math.hypot(g.walker.x - g.mower.x, g.walker.z - g.mower.z) < 1.8; },
  dismount(g) {
    const m = g.mower, s = -1;   // step off to the mower's left
    g.walker.place(m.x + m.fz * 0.9 * s * -1, m.z - m.fx * 0.9 * s * -1, m.a); g.control = 'foot'; g.emit('dismount');
  },
  mount(g) { g.control = 'mower'; g.emit('mount'); },
  // fuel is limited: cans you brought, then (gently) the client's own can for a fee
  canRefuel(g) { return g.modeName === 'mow' && g.job.phase === 'play' && g.mower.fuel < 0.95 && g.inv.cans > 0; },
  canBorrow(g) { return g.modeName === 'mow' && g.job.phase === 'play' && g.mower.fuel <= 0 && g.inv.cans <= 0; },
  borrow(g) { g.inv.cans++; g.job.borrowed++; g.emit('borrow'); },
  nitro(g) {
    if (g.inv.nitro <= 0 || g.job.turbo > 0 || g.control !== 'mower' || g.mower.fuel <= 0) return false;
    g.inv.nitro--; g.job.turbo = 6; g.emit('turbo'); return true;
  },
  exit() { },
};
B.CLIP_COLORS = [[0.443, 0.525, 0.29], [0.573, 0.588, 0.353], [0.322, 0.42, 0.247], [0.647, 0.541, 0.353]];
B.SPARKLE_COLOR = [0.95, 0.86, 0.55];
